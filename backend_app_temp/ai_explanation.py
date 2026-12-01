"""AI-powered alert explanation with local model support and rules-based fallback"""
import json
import logging
from typing import Optional, Dict, Any, List
from datetime import datetime

from .models import Alert, EventLog, Severity, LogType
from .schemas import AIExplanationResponse

logger = logging.getLogger(__name__)

# Try to import local LLM libraries
try:
    from llama_cpp import Llama
    LLAMA_CPP_AVAILABLE = True
except ImportError:
    LLAMA_CPP_AVAILABLE = False

try:
    import ollama
    OLLAMA_AVAILABLE = True
except ImportError:
    OLLAMA_AVAILABLE = False

try:
    from transformers import pipeline, AutoTokenizer, AutoModelForCausalLM
    import torch
    TRANSFORMERS_AVAILABLE = True
except ImportError:
    TRANSFORMERS_AVAILABLE = False


class AIExplanationEngine:
    """AI explanation engine with multiple backend support and rules-based fallback"""

    def __init__(self):
        self.model = None
        self.model_type = None
        self._initialize_model()

    def _initialize_model(self):
        """Initialize the best available local model"""
        # Priority order: Ollama -> llama.cpp -> transformers -> rules-based
        if self._try_ollama():
            return
        if self._try_llama_cpp():
            return
        if self._try_transformers():
            return
        logger.info("No local LLM available, using rules-based fallback")
        self.model_type = "rules"

    def _try_ollama(self) -> bool:
        """Try to connect to Ollama"""
        if not OLLAMA_AVAILABLE:
            return False
        try:
            models = ollama.list()
            if models and 'models' in models and models['models']:
                # Check for suitable models
                suitable_models = [
                    'llama3.2', 'llama3.1', 'llama3', 'mistral', 'qwen2.5',
                    'phi3', 'gemma2', 'neural-chat', 'starling-lm'
                ]
                available = [m['name'] for m in models['models']]
                for model in suitable_models:
                    if any(model in a for a in available):
                        self.model = model
                        self.model_type = "ollama"
                        logger.info(f"Using Ollama model: {model}")
                        return True
        except Exception as e:
            logger.warning(f"Ollama not available: {e}")
        return False

    def _try_llama_cpp(self) -> bool:
        """Try to load a local GGUF model via llama.cpp"""
        if not LLAMA_CPP_AVAILABLE:
            return False
        # Common local model paths
        model_paths = [
            "./models/llama-3.2-3b-instruct.Q4_K_M.gguf",
            "./models/mistral-7b-instruct.Q4_K_M.gguf",
            "./models/phi-3-mini-4k-instruct.Q4_K_M.gguf",
            "./models/qwen2.5-3b-instruct.Q4_K_M.gguf",
            "C:/models/llama-3.2-3b-instruct.Q4_K_M.gguf",
            "C:/models/mistral-7b-instruct.Q4_K_M.gguf",
        ]
        for path in model_paths:
            import os
            if os.path.exists(path):
                try:
                    self.model = Llama(
                        model_path=path,
                        n_ctx=4096,
                        n_threads=4,
                        verbose=False
                    )
                    self.model_type = "llama_cpp"
                    logger.info(f"Using llama.cpp model: {path}")
                    return True
                except Exception as e:
                    logger.warning(f"Failed to load {path}: {e}")
        return False

    def _try_transformers(self) -> bool:
        """Try to load a small model via transformers"""
        if not TRANSFORMERS_AVAILABLE:
            return False
        try:
            # Use a small model that can run on CPU
            model_id = "TinyLlama/TinyLlama-1.1B-Chat-v1.0"
            self.model = pipeline(
                "text-generation",
                model=model_id,
                tokenizer=model_id,
                device=-1,  # CPU
                torch_dtype=torch.float32,
                max_new_tokens=512,
                temperature=0.3,
                do_sample=True
            )
            self.model_type = "transformers"
            logger.info(f"Using transformers model: {model_id}")
            return True
        except Exception as e:
            logger.warning(f"Transformers model not available: {e}")
        return False

    def explain_alert(self, alert: Alert, related_events: List[EventLog] = None) -> AIExplanationResponse:
        """Generate an explanation for an alert"""
        if self.model_type == "ollama":
            return self._explain_ollama(alert, related_events)
        elif self.model_type == "llama_cpp":
            return self._explain_llama_cpp(alert, related_events)
        elif self.model_type == "transformers":
            return self._explain_transformers(alert, related_events)
        else:
            return self._explain_rules_based(alert, related_events)

    def _build_prompt(self, alert: Alert, related_events: List[EventLog] = None) -> str:
        """Build the explanation prompt"""
        events_info = ""
        if related_events:
            events_summary = []
            for e in related_events[:10]:  # Limit to 10 events
                raw = json.loads(e.raw_data) if e.raw_data else {}
                events_summary.append(
                    f"- [{e.timestamp.strftime('%H:%M:%S')}] {e.log_type.value.upper()}: "
                    f"{e.message[:150]} (IP: {e.source_ip or 'N/A'}, User: {e.username or 'N/A'})"
                )
            events_info = "\n".join(events_summary)

        prompt = f"""You are a senior SOC analyst. Explain this security alert in clear, actionable terms.

ALERT DETAILS:
- Title: {alert.title}
- Severity: {alert.severity.value.upper()}
- Rule: {alert.rule_name}
- Description: {alert.description}
- Source IP: {alert.source_ip or 'N/A'}
- Username: {alert.username or 'N/A'}
- Event Count: {alert.event_count}
- Time Range: {alert.first_seen.strftime('%Y-%m-%d %H:%M:%S')} to {alert.last_seen.strftime('%Y-%m-%d %H:%M:%S')}

RELATED EVENTS:
{events_info if events_info else "No related events provided"}

Provide a concise explanation covering:
1. What happened (2-3 sentences)
2. Why this is suspicious (referencing specific events)
3. Recommended investigation steps (3-4 bullet points)
4. Likely MITRE ATT&CK techniques involved

Keep response under 300 words. Be specific and actionable."""
        return prompt

    def _explain_ollama(self, alert: Alert, related_events: List[EventLog]) -> AIExplanationResponse:
        """Generate explanation using Ollama"""
        try:
            prompt = self._build_prompt(alert, related_events)
            response = ollama.generate(
                model=self.model,
                prompt=prompt,
                options={"temperature": 0.3, "num_predict": 512}
            )
            explanation = response['response'].strip()
            return AIExplanationResponse(
                alert_id=alert.id,
                explanation=explanation,
                confidence=0.85,
                model_used=f"ollama/{self.model}"
            )
        except Exception as e:
            logger.error(f"Ollama explanation failed: {e}")
            return self._explain_rules_based(alert, related_events)

    def _explain_llama_cpp(self, alert: Alert, related_events: List[EventLog]) -> AIExplanationResponse:
        """Generate explanation using llama.cpp"""
        try:
            prompt = self._build_prompt(alert, related_events)
            # Format for chat models
            formatted = f"<|user|>\n{prompt}\n<|assistant|>\n"
            response = self.model(
                formatted,
                max_tokens=512,
                temperature=0.3,
                stop=["<|user|>", "<|end|>"],
                echo=False
            )
            explanation = response['choices'][0]['text'].strip()
            return AIExplanationResponse(
                alert_id=alert.id,
                explanation=explanation,
                confidence=0.80,
                model_used="llama.cpp/local"
            )
        except Exception as e:
            logger.error(f"llama.cpp explanation failed: {e}")
            return self._explain_rules_based(alert, related_events)

    def _explain_transformers(self, alert: Alert, related_events: List[EventLog]) -> AIExplanationResponse:
        """Generate explanation using transformers"""
        try:
            prompt = self._build_prompt(alert, related_events)
            response = self.model(prompt, max_new_tokens=512, temperature=0.3)
            explanation = response[0]['generated_text'][len(prompt):].strip()
            return AIExplanationResponse(
                alert_id=alert.id,
                explanation=explanation,
                confidence=0.70,
                model_used="transformers/TinyLlama"
            )
        except Exception as e:
            logger.error(f"Transformers explanation failed: {e}")
            return self._explain_rules_based(alert, related_events)

    def _explain_rules_based(self, alert: Alert, related_events: List[EventLog] = None) -> AIExplanationResponse:
        """Rules-based explanation fallback (no AI model required)"""
        explanations = {
            "brute_force_login": self._explain_brute_force,
            "suspicious_ip_activity": self._explain_suspicious_ip,
            "unusual_login_time": self._explain_unusual_time,
            "port_scan_detection": self._explain_port_scan,
            "c2_beaconing": self._explain_c2_beacon,
            "lateral_movement": self._explain_lateral_movement,
            "privilege_escalation": self._explain_privilege_escalation,
            "data_exfiltration": self._explain_data_exfiltration,
            "suspicious_process": self._explain_suspicious_process,
            "credential_access": self._explain_credential_access,
        }

        explainer = explanations.get(alert.rule_name, self._explain_generic)
        explanation = explainer(alert, related_events)

        return AIExplanationResponse(
            alert_id=alert.id,
            explanation=explanation,
            confidence=0.90,  # High confidence in deterministic rules
            model_used="rules-based"
        )

    def _explain_brute_force(self, alert: Alert, events: List[EventLog]) -> str:
        ip = alert.source_ip or "unknown IP"
        user = alert.username or "unknown user"
        count = alert.event_count
        window = f"{(alert.last_seen - alert.first_seen).total_seconds() / 60:.0f}"

        return f"""## Alert Explanation: Brute Force Attack

**What Happened:**
Detected {count} failed login attempts for user '{user}' from {ip} within {window} minutes. This pattern indicates an automated brute force or credential stuffing attack where an attacker systematically tries multiple passwords.

**Why This Is Suspicious:**
- High volume of failures (Event ID 4625) in a short timeframe
- Same source IP and target username combination
- Failure reasons typically show "unknown user name or bad password" (0xC000006D)
- Logon type often shows Network (3) or RemoteInteractive (10) - typical for remote attacks

**Recommended Investigation Steps:**
1. **Verify account status** - Check if '{user}' account is locked out (Event ID 4740) or disabled
2. **Block source IP** - Add {ip} to firewall blocklist at perimeter and host level
3. **Review authentication logs** - Check for any successful logins (Event ID 4624) from this IP after the failures
4. **Check for credential reuse** - Determine if this username appears in other failed attempts across different IPs
5. **Assess password policy** - Ensure account lockout thresholds and complexity requirements are enforced

**MITRE ATT&CK Techniques:**
- T1110.001 - Brute Force: Password Guessing
- T1110.003 - Brute Force: Password Spraying
- T1110.004 - Brute Force: Credential Stuffing"""

    def _explain_suspicious_ip(self, alert: Alert, events: List[EventLog]) -> str:
        ip = alert.source_ip or "unknown IP"
        count = alert.event_count
        event_types = set(e.log_type.value for e in events) if events else set()

        return f"""## Alert Explanation: Suspicious IP Activity

**What Happened:**
Detected {count} security events originating from {ip}, an IP address associated with known threat actor infrastructure. Activity spans {len(event_types)} event types: {', '.join(event_types)}.

**Why This Is Suspicious:**
- Source IP matches known malicious IP ranges (VPN/proxy exits, Tor exits, bulletproof hosting)
- Multiple event types suggest reconnaissance or multi-stage attack
- Activity may include failed logins, blocked connections, and network probes

**Recommended Investigation Steps:**
1. **Block IP immediately** - Add {ip} to blocklists at firewall, WAF, and endpoint levels
2. **Correlate with threat intel** - Check VirusTotal, AbuseIPDB, AlienVault OTX for {ip}
3. **Review all events from this IP** - Look for any successful authentications or data access
4. **Check for lateral movement** - See if this IP accessed internal systems after initial probe
5. **Update threat feeds** - Ensure this IP is in your automated blocklists

**MITRE ATT&CK Techniques:**
- T1590.005 - Active Scanning: IP Block Scanning
- T1590.001 - Active Scanning: Vulnerability Scanning
- T1190 - Exploit Public-Facing Application"""

    def _explain_unusual_time(self, alert: Alert, events: List[EventLog]) -> str:
        user = alert.username or "unknown user"
        count = alert.event_count
        times = ", ".join(e.timestamp.strftime('%H:%M') for e in events[:5]) if events else "N/A"

        return f"""## Alert Explanation: Unusual Login Time

**What Happened:**
User '{user}' authenticated {count} times during unusual hours (outside 06:00-22:00). Login times: {times}.

**Why This Is Suspicious:**
- Legitimate users typically follow predictable schedules
- Off-hours access may indicate compromised credentials used by attackers in different timezones
- Could indicate insider threat or unauthorized remote access

**Recommended Investigation Steps:**
1. **Verify with user** - Contact '{user}' to confirm legitimate off-hours activity
2. **Check source IP geography** - Determine if logins originate from expected locations
3. **Review VPN/Remote access logs** - Correlate with remote access solutions
4. **Check for concurrent sessions** - Look for overlapping logins from different locations
5. **Review user's typical schedule** - Compare with historical login patterns (30-day baseline)

**MITRE ATT&CK Techniques:**
- T1078 - Valid Accounts
- T1550.002 - Use Alternate Authentication Material: Pass the Hash
- T1133 - External Remote Services"""

    def _explain_port_scan(self, alert: Alert, events: List[EventLog]) -> str:
        ip = alert.source_ip or "unknown IP"
        dest_ips = len(set(e.destination_ip for e in events if e.destination_ip))
        ports = set()
        for e in events:
            raw = json.loads(e.raw_data) if e.raw_data else {}
            if raw.get("DestPort"):
                ports.add(raw["DestPort"])

        return f"""## Alert Explanation: Port Scan Detection

**What Happened:**
Source IP {ip} attempted connections to {dest_ips} unique internal hosts across {len(ports)} distinct ports. The majority of connections were blocked by the firewall.

**Why This Is Suspicious:**
- High port diversity indicates reconnaissance, not legitimate service access
- Targeting multiple internal hosts suggests network mapping
- Blocked connections show the attacker is probing for open services

**Recommended Investigation Steps:**
1. **Identify targeted services** - Review which ports were probed (e.g., 3389=RDP, 445=SMB, 22=SSH)
2. **Check for follow-on activity** - Look for exploitation attempts against discovered open ports
3. **Block source IP** - Add {ip} to perimeter and host firewalls
4. **Review internal host exposure** - Ensure only necessary ports are accessible internally
5. **Monitor for credential attacks** - Port scans often precede brute force against discovered services

**MITRE ATT&CK Techniques:**
- T1590.005 - Active Scanning: IP Block Scanning
- T1590.001 - Active Scanning: Vulnerability Scanning
- T1046 - Network Service Discovery"""

    def _explain_c2_beacon(self, alert: Alert, events: List[EventLog]) -> str:
        src = alert.source_ip or "unknown IP"
        dst = events[0].destination_ip if events else "unknown IP"
        interval = (alert.last_seen - alert.first_seen).total_seconds() / alert.event_count if alert.event_count > 1 else 0

        return f"""## Alert Explanation: Potential C2 Beaconing

**What Happened:**
Detected regular network connections from {src} to {dst} at ~{interval:.0f}-second intervals with small packet sizes (<512 bytes). This pattern is highly characteristic of command-and-control (C2) beaconing.

**Why This Is Suspicious:**
- Low coefficient of variation in connection intervals (machine-generated timing)
- Small, consistent packet sizes (heartbeat/check-in traffic)
- Persistent connections over extended period
- Often uses standard ports (443, 80) to blend with legitimate traffic

**Recommended Investigation Steps:**
1. **Isolate the source host** - Disconnect {src} from network immediately
2. **Capture memory dump** - Analyze for malware, injected code, or suspicious processes
3. **Analyze destination** - Check {dst} reputation, hosting provider, domain registration
4. **Review process execution** - Identify which process on {src} is making these connections
5. **Check for lateral movement** - Determine if other hosts show similar beaconing patterns

**MITRE ATT&CK Techniques:**
- T1071.001 - Application Layer Protocol: Web Protocols
- T1095 - Non-Application Layer Protocol
- T1573.001 - Encrypted Channel: Symmetric Cryptography
- T1008 - Fallback Channels"""

    def _explain_lateral_movement(self, alert: Alert, events: List[EventLog]) -> str:
        tools = set()
        for e in events or []:
            raw = json.loads(e.raw_data) if e.raw_data else {}
            cmdline = raw.get("CommandLine", "").lower()
            for tool in ["psexec", "wmic", "wmiexec", "smbexec", "atexec", "dcomexec", "invoke-wmiexec"]:
                if tool in cmdline:
                    tools.add(tool)

        user = alert.username or "unknown user"
        return f"""## Alert Explanation: Lateral Movement Detected

**What Happened:**
Detected execution of lateral movement tools ({', '.join(tools) if tools else 'unknown'}) by user '{user}'. These tools are commonly used to execute commands on remote systems.

**Why This Is Suspicious:**
- Tools like PsExec, WMI, and SMB are dual-use but rarely needed by regular users
- Often used after initial compromise to spread through the network
- May indicate credential theft and reuse across systems

**Recommended Investigation Steps:**
1. **Identify source and target hosts** - Determine which systems were accessed
2. **Verify account usage** - Confirm '{user}' legitimately uses these admin tools
3. **Check for credential theft** - Look for LSASS access, SAM dumps, or Pass-the-Hash
4. **Review admin group membership** - Ensure '{user}' should have administrative privileges
5. **Search for persistence** - Check scheduled tasks, services, WMI subscriptions on target hosts

**MITRE ATT&CK Techniques:**
- T1021.002 - Remote Services: SMB/Windows Admin Shares
- T1021.003 - Remote Services: Distributed Component Object Model
- T1021.004 - Remote Services: Pass the Hash
- T1550.002 - Use Alternate Authentication Material: Pass the Hash
- T1550.003 - Use Alternate Authentication Material: Pass the Ticket"""

    def _explain_privilege_escalation(self, alert: Alert, events: List[EventLog]) -> str:
        user = alert.username or "unknown user"
        return f"""## Alert Explanation: Privilege Escalation Attempt

**What Happened:**
Detected process executions by '{user}' with privilege escalation indicators (UAC bypass attempts, token manipulation, elevated token creation).

**Why This Is Suspicious:**
- Standard users should not be triggering elevation prompts programmatically
- UAC bypass techniques are commonly used by malware and attackers
- Token manipulation can lead to SYSTEM-level access

**Recommended Investigation Steps:**
1. **Identify the specific technique** - Review command lines for known bypass methods (fodhelper, eventvwr, sdclt, etc.)
2. **Check process parent-child relationships** - Identify what spawned the elevated process
3. **Review user privileges** - Confirm '{user}' should not have admin rights
4. **Scan for malware** - Run EDR/AV scan on the affected host
5. **Check for persistence** - Look for registry run keys, scheduled tasks, services created

**MITRE ATT&CK Techniques:**
- T1548.002 - Abuse Elevation Control Mechanism: Bypass User Account Control
- T1134 - Access Token Manipulation
- T1055 - Process Injection
- T1548.001 - Abuse Elevation Control Mechanism: Setuid and Setgid"""

    def _explain_data_exfiltration(self, alert: Alert, events: List[EventLog]) -> str:
        ip = alert.source_ip or "unknown IP"
        mb = sum(json.loads(e.raw_data).get("BytesSent", 0) for e in events if e.raw_data) / (1024*1024) if events else 0
        return f"""## Alert Explanation: Potential Data Exfiltration

**What Happened:**
Detected {mb:.1f} MB of outbound data transfer from {ip} across {alert.event_count} connections. This volume exceeds normal operational baselines.

**Why This Is Suspicious:**
- Large outbound transfers to external IPs are uncommon for workstations
- May indicate staged data collection and upload
- Could use standard protocols (HTTPS, DNS) to evade detection

**Recommended Investigation Steps:**
1. **Identify the process** - Determine which application generated the traffic
2. **Analyze destination** - Check reputation of destination IPs/domains
3. **Review file access logs** - Correlate with large file reads prior to transfer
4. **Check for compression/encryption** - Look for archive creation (zip, rar, 7z) before transfer
5. **Verify business justification** - Confirm if user '{ip}' should be uploading large datasets

**MITRE ATT&CK Techniques:**
- T1041 - Exfiltration Over Command and Control Channel
- T1048 - Exfiltration Over Alternative Protocol
- T1567.002 - Exfiltration to Cloud Storage
- T1020 - Automated Exfiltration"""

    def _explain_suspicious_process(self, alert: Alert, events: List[EventLog]) -> str:
        user = alert.username or "unknown user"
        categories = set()
        for e in events or []:
            raw = json.loads(e.raw_data) if e.raw_data else {}
            cmdline = raw.get("CommandLine", "").lower()
            if any(p in cmdline for p in ["powershell", "cmd", "wscript", "cscript"]):
                categories.add("Scripting engines")
            if any(p in cmdline for p in ["certutil", "bitsadmin", "regsvr32", "mshta", "rundll32"]):
                categories.add("LOLBins (Living Off The Land)")
            if any(p in cmdline for p in ["-enc", "encoded", "frombase64", "iex", "invoke-expression"]):
                categories.add("Obfuscated/Encoded commands")
            if any(p in cmdline for p in ["whoami", "systeminfo", "tasklist", "netstat", "ipconfig"]):
                categories.add("System reconnaissance")

        return f"""## Alert Explanation: Suspicious Process Execution

**What Happened:**
Detected {alert.event_count} suspicious process executions by '{user}' matching categories: {', '.join(categories) if categories else 'General suspicious activity'}.

**Why This Is Suspicious:**
- LOLBins are legitimate Windows binaries abused for malicious purposes
- Encoded commands hide malicious payloads from basic detection
- Reconnaissance commands gather intelligence for further attacks
- Scripting engines provide powerful post-exploitation capabilities

**Recommended Investigation Steps:**
1. **Capture full command lines** - Review complete arguments for each suspicious execution
2. **Check parent processes** - Identify what launched these processes (phishing, exploit, etc.)
3. **Analyze script content** - If scripts were run, recover and analyze their content
4. **Check for persistence** - Look for scheduled tasks, services, or registry modifications
5. **Review user context** - Determine if '{user}' has legitimate need for these tools

**MITRE ATT&CK Techniques:**
- T1059.001 - Command and Scripting Interpreter: PowerShell
- T1059.003 - Command and Scripting Interpreter: Windows Command Shell
- T1218 - System Binary Proxy Execution
- T1027 - Obfuscated/Stored Information
- T1082 - System Information Discovery
- T1069.002 - Permission Groups Discovery: Permission Groups"""

    def _explain_credential_access(self, alert: Alert, events: List[EventLog]) -> str:
        user = alert.username or "unknown user"
        targets = set()
        for e in events or []:
            raw = json.loads(e.raw_data) if e.raw_data else {}
            obj = raw.get("ObjectName", "").lower()
            if "lsass" in obj: targets.add("LSASS memory")
            if "sam" in obj: targets.add("SAM registry hive")
            if "system" in obj and "config" in obj: targets.add("SYSTEM registry hive")
            if "ntds" in obj: targets.add("NTDS.dit (AD database)")
            if "dpapi" in obj or "masterkey" in obj: targets.add("DPAPI master keys")

        return f"""## Alert Explanation: Credential Access Attempt

**What Happened:**
Detected {alert.event_count} attempts by '{user}' to access credential material including: {', '.join(targets) if targets else 'credential stores'}.

**Why This Is Suspicious:**
- LSASS memory contains plaintext credentials, Kerberos tickets, NTLM hashes
- SAM/SYSTEM hives allow offline hash extraction
- NTDS.dit contains all domain credentials
- DPAPI master keys decrypt user secrets (passwords, certs, keys)
- These are primary objectives for post-exploitation

**Recommended Investigation Steps:**
1. **IMMEDIATE: Isolate the host** - Prevent further credential theft
2. **Identify the tool** - procdump, comsvcs.dll, mimikatz, sekurlsa, etc.
3. **Force password resets** - For all accounts potentially exposed (domain + local)
4. **Check for lateral movement** - Stolen credentials enable rapid spreading
5. **Review admin accounts** - Prioritize reset for privileged accounts
6. **Enable credential guard** - If not already, deploy Windows Defender Credential Guard

**MITRE ATT&CK Techniques:**
- T1003.001 - OS Credential Dumping: LSASS Memory
- T1003.002 - OS Credential Dumping: Security Account Manager
- T1003.003 - OS Credential Dumping: NTDS
- T1003.004 - OS Credential Dumping: LSA Secrets
- T1003.005 - OS Credential Dumping: Cached Domain Credentials
- T1003.006 - OS Credential Dumping: DPAPI"""

    def _explain_generic(self, alert: Alert, events: List[EventLog]) -> str:
        return f"""## Alert Explanation: {alert.title}

**What Happened:**
{alert.description}

**Why This Is Suspicious:**
This alert was triggered by the '{alert.rule_name}' detection rule. The rule identified {alert.event_count} events matching suspicious patterns over the period {alert.first_seen.strftime('%Y-%m-%d %H:%M')} to {alert.last_seen.strftime('%Y-%m-%d %H:%M')}.

**Recommended Investigation Steps:**
1. **Review the raw events** - Examine the {alert.event_count} events that triggered this alert
2. **Correlate with other alerts** - Check for related alerts from the same IP, user, or time period
3. **Verify context** - Determine if the activity has a legitimate business justification
4. **Escalate if confirmed** - Follow your incident response playbook for {alert.severity.value} severity alerts

**MITRE ATT&CK Techniques:**
- Refer to the specific detection rule for relevant technique mappings"""


# Global instance
_ai_engine = None


def get_ai_engine() -> AIExplanationEngine:
    """Get or create the global AI engine instance"""
    global _ai_engine
    if _ai_engine is None:
        _ai_engine = AIExplanationEngine()
    return _ai_engine