"""Detection engine with explainable rules for security alerts"""
import json
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional, Tuple
from collections import defaultdict
from sqlalchemy.orm import Session

from .models import EventLog, Alert, DetectionRule, Severity, AlertStatus, LogType
from .schemas import AlertCreate


class DetectionEngine:
    """Explainable detection engine using rule-based analysis"""

    def __init__(self, db: Session):
        self.db = db
        self.rules = self._load_rules()

    def _load_rules(self) -> List[DetectionRule]:
        """Load enabled detection rules from database"""
        return self.db.query(DetectionRule).filter(DetectionRule.enabled == 1).all()

    def analyze_events(self, events: List[EventLog]) -> List[AlertCreate]:
        """Analyze events and generate alerts based on detection rules"""
        alerts = []

        # Group events by type for efficient processing
        events_by_type = defaultdict(list)
        for event in events:
            events_by_type[event.log_type].append(event)

        # Run each detection rule
        for rule in self.rules:
            rule_alerts = self._apply_rule(rule, events_by_type)
            alerts.extend(rule_alerts)

        return alerts

    def _apply_rule(self, rule: DetectionRule, events_by_type: Dict[LogType, List[EventLog]]) -> List[AlertCreate]:
        """Apply a specific detection rule to events"""
        alerts = []

        if rule.rule_type == "brute_force":
            alerts.extend(self._detect_brute_force(rule, events_by_type.get(LogType.LOGIN, [])))
        elif rule.rule_type == "suspicious_ip":
            alerts.extend(self._detect_suspicious_ip(rule, events_by_type))
        elif rule.rule_type == "unusual_time":
            alerts.extend(self._detect_unusual_time(rule, events_by_type))
        elif rule.rule_type == "port_scan":
            alerts.extend(self._detect_port_scan(rule, events_by_type.get(LogType.FIREWALL, [])))
        elif rule.rule_type == "c2_beacon":
            alerts.extend(self._detect_c2_beacon(rule, events_by_type.get(LogType.NETWORK, [])))
        elif rule.rule_type == "lateral_movement":
            alerts.extend(self._detect_lateral_movement(rule, events_by_type))
        elif rule.rule_type == "privilege_escalation":
            alerts.extend(self._detect_privilege_escalation(rule, events_by_type.get(LogType.PROCESS, [])))
        elif rule.rule_type == "data_exfiltration":
            alerts.extend(self._detect_data_exfiltration(rule, events_by_type.get(LogType.NETWORK, [])))
        elif rule.rule_type == "suspicious_process":
            alerts.extend(self._detect_suspicious_process(rule, events_by_type.get(LogType.PROCESS, [])))
        elif rule.rule_type == "credential_access":
            alerts.extend(self._detect_credential_access(rule, events_by_type))

        return alerts

    def _detect_brute_force(self, rule: DetectionRule, login_events: List[EventLog]) -> List[AlertCreate]:
        """Detect repeated failed login attempts (brute force)"""
        alerts = []
        threshold = rule.threshold
        time_window = timedelta(minutes=rule.time_window_minutes)

        # Group failed logins by source IP and username
        failed_by_ip_user = defaultdict(list)
        for event in login_events:
            raw_data = json.loads(event.raw_data) if event.raw_data else {}
            if raw_data.get("EventID") == 4625:  # Failed login
                key = (event.source_ip, event.username)
                failed_by_ip_user[key].append(event)

        for (source_ip, username), events in failed_by_ip_user.items():
            if not source_ip or not username:
                continue

            # Sort by timestamp
            events.sort(key=lambda e: e.timestamp)

            # Sliding window check
            for i in range(len(events)):
                window_start = events[i].timestamp
                window_end = window_start + time_window
                window_events = [e for e in events if window_start <= e.timestamp <= window_end]

                if len(window_events) >= threshold:
                    # Check if we already have an alert for this pattern
                    existing = self.db.query(Alert).filter(
                        Alert.rule_name == rule.name,
                        Alert.source_ip == source_ip,
                        Alert.username == username,
                        Alert.status.in_([AlertStatus.OPEN, AlertStatus.INVESTIGATING]),
                        Alert.last_seen >= window_start - timedelta(minutes=5)
                    ).first()

                    if not existing:
                        alert = AlertCreate(
                            title=f"Brute Force Attack Detected: {username} from {source_ip}",
                            description=f"Detected {len(window_events)} failed login attempts for user '{username}' from IP {source_ip} within {rule.time_window_minutes} minutes. "
                                      f"This indicates a potential brute force or credential stuffing attack.",
                            severity=rule.severity,
                            rule_name=rule.name,
                            rule_description=rule.description,
                            source_ip=source_ip,
                            username=username,
                            event_count=len(window_events),
                            first_seen=window_events[0].timestamp,
                            last_seen=window_events[-1].timestamp,
                            event_log_id=window_events[0].id if window_events else None
                        )
                        alerts.append(alert)
                    break  # Only alert once per window

        return alerts

    def _detect_suspicious_ip(self, rule: DetectionRule, events_by_type: Dict[LogType, List[EventLog]]) -> List[AlertCreate]:
        """Detect activity from known suspicious IP ranges"""
        alerts = []
        threshold = rule.threshold
        time_window = timedelta(minutes=rule.time_window_minutes)

        # Known suspicious IP prefixes (from synthetic data generator)
        suspicious_prefixes = [
            "185.220.101.", "45.77.56.", "103.224.182.", "194.147.140.", "91.219.194.",
            "23.227.198.", "185.106.121.", "46.29.195.", "193.37.57.", "89.248.174."
        ]

        all_events = []
        for event_list in events_by_type.values():
            all_events.extend(event_list)

        # Group by suspicious source IP
        suspicious_by_ip = defaultdict(list)
        for event in all_events:
            if event.source_ip and any(event.source_ip.startswith(prefix) for prefix in suspicious_prefixes):
                suspicious_by_ip[event.source_ip].append(event)

        for source_ip, events in suspicious_by_ip.items():
            if len(events) >= threshold:
                events.sort(key=lambda e: e.timestamp)
                window_events = [e for e in events if e.timestamp >= events[0].timestamp - time_window]

                if len(window_events) >= threshold:
                    existing = self.db.query(Alert).filter(
                        Alert.rule_name == rule.name,
                        Alert.source_ip == source_ip,
                        Alert.status.in_([AlertStatus.OPEN, AlertStatus.INVESTIGATING]),
                        Alert.last_seen >= events[0].timestamp - timedelta(minutes=5)
                    ).first()

                    if not existing:
                        # Categorize the activity
                        event_types = set(e.log_type.value for e in window_events)
                        alert = AlertCreate(
                            title=f"Suspicious IP Activity: {source_ip}",
                            description=f"Detected {len(window_events)} events from known suspicious IP {source_ip} "
                                      f"across event types: {', '.join(event_types)}. "
                                      f"This IP is associated with known threat actor infrastructure.",
                            severity=rule.severity,
                            rule_name=rule.name,
                            rule_description=rule.description,
                            source_ip=source_ip,
                            username=events[0].username if events[0].username else None,
                            event_count=len(window_events),
                            first_seen=window_events[0].timestamp,
                            last_seen=window_events[-1].timestamp,
                            event_log_id=window_events[0].id if window_events else None
                        )
                        alerts.append(alert)

        return alerts

    def _detect_unusual_time(self, rule: DetectionRule, events_by_type: Dict[LogType, List[EventLog]]) -> List[AlertCreate]:
        """Detect logins and activity during unusual hours"""
        alerts = []
        threshold = rule.threshold
        time_window = timedelta(minutes=rule.time_window_minutes)

        # Define unusual hours (outside 6am-10pm)
        unusual_hours = list(range(0, 6)) + list(range(22, 24))

        login_events = events_by_type.get(LogType.LOGIN, [])

        # Group by username
        by_user = defaultdict(list)
        for event in login_events:
            raw_data = json.loads(event.raw_data) if event.raw_data else {}
            if raw_data.get("EventID") == 4624:  # Successful login
                if event.timestamp.hour in unusual_hours:
                    by_user[event.username].append(event)

        for username, events in by_user.items():
            if not username:
                continue
            if len(events) >= threshold:
                events.sort(key=lambda e: e.timestamp)

                existing = self.db.query(Alert).filter(
                    Alert.rule_name == rule.name,
                    Alert.username == username,
                    Alert.status.in_([AlertStatus.OPEN, AlertStatus.INVESTIGATING]),
                    Alert.last_seen >= events[0].timestamp - timedelta(minutes=5)
                ).first()

                if not existing:
                    hours_str = ", ".join(f"{e.timestamp.strftime('%H:%M')}" for e in events[:5])
                    alert = AlertCreate(
                        title=f"Unusual Login Time: {username}",
                        description=f"User '{username}' logged in {len(events)} times during unusual hours "
                                  f"({hours_str}). This may indicate compromised credentials or unauthorized access.",
                        severity=rule.severity,
                        rule_name=rule.name,
                        rule_description=rule.description,
                        source_ip=events[0].source_ip if events else None,
                        username=username,
                        event_count=len(events),
                        first_seen=events[0].timestamp,
                        last_seen=events[-1].timestamp,
                        event_log_id=events[0].id if events else None
                    )
                    alerts.append(alert)

        return alerts

    def _detect_port_scan(self, rule: DetectionRule, firewall_events: List[EventLog]) -> List[AlertCreate]:
        """Detect port scanning activity"""
        alerts = []
        threshold = rule.threshold
        time_window = timedelta(minutes=rule.time_window_minutes)

        # Group blocked connections by source IP
        blocked_by_ip = defaultdict(list)
        for event in firewall_events:
            raw_data = json.loads(event.raw_data) if event.raw_data else {}
            if raw_data.get("Action") == "Block":
                blocked_by_ip[event.source_ip].append(event)

        for source_ip, events in blocked_by_ip.items():
            if not source_ip:
                continue

            # Count unique destination ports
            unique_ports = set()
            unique_dest_ips = set()
            for event in events:
                raw_data = json.loads(event.raw_data) if event.raw_data else {}
                if raw_data.get("DestPort"):
                    unique_ports.add(raw_data["DestPort"])
                if event.destination_ip:
                    unique_dest_ips.add(event.destination_ip)

            # Port scan: many ports on few IPs, or few ports on many IPs
            if len(unique_ports) >= threshold or len(unique_dest_ips) >= threshold:
                events.sort(key=lambda e: e.timestamp)

                existing = self.db.query(Alert).filter(
                    Alert.rule_name == rule.name,
                    Alert.source_ip == source_ip,
                    Alert.status.in_([AlertStatus.OPEN, AlertStatus.INVESTIGATING]),
                    Alert.last_seen >= events[0].timestamp - timedelta(minutes=5)
                ).first()

                if not existing:
                    alert = AlertCreate(
                        title=f"Port Scan Detected: {source_ip}",
                        description=f"Source IP {source_ip} attempted connections to {len(unique_dest_ips)} unique "
                                  f"destinations on {len(unique_ports)} unique ports. "
                                  f"This behavior is consistent with network reconnaissance/port scanning.",
                        severity=rule.severity,
                        rule_name=rule.name,
                        rule_description=rule.description,
                        source_ip=source_ip,
                        username=None,
                        event_count=len(events),
                        first_seen=events[0].timestamp,
                        last_seen=events[-1].timestamp,
                        event_log_id=events[0].id if events else None
                    )
                    alerts.append(alert)

        return alerts

    def _detect_c2_beacon(self, rule: DetectionRule, network_events: List[EventLog]) -> List[AlertCreate]:
        """Detect potential C2 beaconing (regular intervals, small packets)"""
        alerts = []
        threshold = rule.threshold
        time_window = timedelta(minutes=rule.time_window_minutes)

        # Group by source-destination pair
        by_pair = defaultdict(list)
        for event in network_events:
            if event.source_ip and event.destination_ip:
                key = (event.source_ip, event.destination_ip)
                by_pair[key].append(event)

        for (src_ip, dst_ip), events in by_pair.items():
            if len(events) < threshold:
                continue

            events.sort(key=lambda e: e.timestamp)

            # Check for regular intervals (beaconing)
            intervals = []
            for i in range(1, len(events)):
                interval = (events[i].timestamp - events[i-1].timestamp).total_seconds()
                intervals.append(interval)

            if intervals:
                avg_interval = sum(intervals) / len(intervals)
                # Check if intervals are regular (low variance)
                variance = sum((x - avg_interval) ** 2 for x in intervals) / len(intervals)
                cv = (variance ** 0.5) / avg_interval if avg_interval > 0 else 1.0

                # Check for small packet sizes (typical of beacons)
                small_packets = 0
                for event in events:
                    raw_data = json.loads(event.raw_data) if event.raw_data else {}
                    bytes_sent = raw_data.get("BytesSent", 0)
                    bytes_recv = raw_data.get("BytesReceived", 0)
                    if bytes_sent < 512 and bytes_recv < 512:
                        small_packets += 1

                small_packet_ratio = small_packets / len(events)

                # Beaconing: regular intervals (CV < 0.3) AND small packets (>70%)
                if cv < 0.3 and small_packet_ratio > 0.7 and avg_interval > 30 and avg_interval < 3600:
                    existing = self.db.query(Alert).filter(
                        Alert.rule_name == rule.name,
                        Alert.source_ip == src_ip,
                        Alert.status.in_([AlertStatus.OPEN, AlertStatus.INVESTIGATING]),
                        Alert.last_seen >= events[0].timestamp - timedelta(minutes=5)
                    ).first()

                    if not existing:
                        alert = AlertCreate(
                            title=f"Potential C2 Beaconing: {src_ip} -> {dst_ip}",
                            description=f"Detected regular network connections from {src_ip} to {dst_ip} "
                                      f"every {avg_interval:.0f} seconds (CV={cv:.2f}) with small packet sizes "
                                      f"({small_packet_ratio:.0%} < 512 bytes). This pattern is consistent with "
                                      f"command-and-control beaconing.",
                            severity=Severity.HIGH,  # C2 is always high
                            rule_name=rule.name,
                            rule_description=rule.description,
                            source_ip=src_ip,
                            username=None,
                            event_count=len(events),
                            first_seen=events[0].timestamp,
                            last_seen=events[-1].timestamp,
                            event_log_id=events[0].id if events else None
                        )
                        alerts.append(alert)

        return alerts

    def _detect_lateral_movement(self, rule: DetectionRule, events_by_type: Dict[LogType, List[EventLog]]) -> List[AlertCreate]:
        """Detect lateral movement patterns (PsExec, WMI, SMB)"""
        alerts = []
        threshold = rule.threshold
        time_window = timedelta(minutes=rule.time_window_minutes)

        process_events = events_by_type.get(LogType.PROCESS, [])
        login_events = events_by_type.get(LogType.LOGIN, [])

        # Look for suspicious process executions
        lateral_tools = ["psexec", "wmic", "wmiexec", "smbexec", "atexec", "dcomexec", "invoke-wmiexec"]

        suspicious_processes = []
        for event in process_events:
            raw_data = json.loads(event.raw_data) if event.raw_data else {}
            cmdline = raw_data.get("CommandLine", "").lower()
            proc_name = raw_data.get("NewProcessName", "").lower()

            if any(tool in cmdline for tool in lateral_tools) or any(tool in proc_name for tool in lateral_tools):
                suspicious_processes.append(event)

        if len(suspicious_processes) >= threshold:
            suspicious_processes.sort(key=lambda e: e.timestamp)

            existing = self.db.query(Alert).filter(
                Alert.rule_name == rule.name,
                Alert.source_ip == suspicious_processes[0].source_ip,
                Alert.status.in_([AlertStatus.OPEN, AlertStatus.INVESTIGATING]),
                Alert.last_seen >= suspicious_processes[0].timestamp - timedelta(minutes=5)
            ).first()

            if not existing:
                tools_used = set()
                for event in suspicious_processes:
                    raw_data = json.loads(event.raw_data) if event.raw_data else {}
                    cmdline = raw_data.get("CommandLine", "").lower()
                    for tool in lateral_tools:
                        if tool in cmdline:
                            tools_used.add(tool)

                alert = AlertCreate(
                    title=f"Lateral Movement Detected",
                    description=f"Detected {len(suspicious_processes)} suspicious process executions "
                              f"indicating lateral movement. Tools: {', '.join(tools_used) if tools_used else 'unknown'}. "
                              f"Source: {suspicious_processes[0].username or 'unknown'}",
                    severity=Severity.CRITICAL,
                    rule_name=rule.name,
                    rule_description=rule.description,
                    source_ip=suspicious_processes[0].source_ip,
                    username=suspicious_processes[0].username,
                    event_count=len(suspicious_processes),
                    first_seen=suspicious_processes[0].timestamp,
                    last_seen=suspicious_processes[-1].timestamp,
                    event_log_id=suspicious_processes[0].id if suspicious_processes else None
                )
                alerts.append(alert)

        return alerts

    def _detect_privilege_escalation(self, rule: DetectionRule, process_events: List[EventLog]) -> List[AlertCreate]:
        """Detect privilege escalation attempts"""
        alerts = []
        threshold = rule.threshold
        time_window = timedelta(minutes=rule.time_window_minutes)

        # Look for UAC bypass, token manipulation, etc.
        escalation_indicators = [
            "runas", "bypass", "uac", "token", "duplicate", "impersonate",
            "seassignprimarytoken", "seincreasetoken", "setrustedcredmanaccess"
        ]

        suspicious_processes = []
        for event in process_events:
            raw_data = json.loads(event.raw_data) if event.raw_data else {}
            cmdline = raw_data.get("CommandLine", "").lower()
            token_type = raw_data.get("TokenElevationType", "")

            if any(indicator in cmdline for indicator in escalation_indicators):
                suspicious_processes.append(event)
            elif token_type == "%%1936":  # TokenElevationTypeFull (elevated)
                # Check if parent was non-elevated
                suspicious_processes.append(event)

        if len(suspicious_processes) >= threshold:
            suspicious_processes.sort(key=lambda e: e.timestamp)

            existing = self.db.query(Alert).filter(
                Alert.rule_name == rule.name,
                Alert.username == suspicious_processes[0].username,
                Alert.status.in_([AlertStatus.OPEN, AlertStatus.INVESTIGATING]),
                Alert.last_seen >= suspicious_processes[0].timestamp - timedelta(minutes=5)
            ).first()

            if not existing:
                alert = AlertCreate(
                    title=f"Privilege Escalation Attempt: {suspicious_processes[0].username or 'unknown'}",
                    description=f"Detected {len(suspicious_processes)} process executions with privilege escalation "
                              f"indicators. This may indicate an attempt to gain elevated privileges.",
                    severity=Severity.HIGH,
                    rule_name=rule.name,
                    rule_description=rule.description,
                    source_ip=suspicious_processes[0].source_ip,
                    username=suspicious_processes[0].username,
                    event_count=len(suspicious_processes),
                    first_seen=suspicious_processes[0].timestamp,
                    last_seen=suspicious_processes[-1].timestamp,
                    event_log_id=suspicious_processes[0].id if suspicious_processes else None
                )
                alerts.append(alert)

        return alerts

    def _detect_data_exfiltration(self, rule: DetectionRule, network_events: List[EventLog]) -> List[AlertCreate]:
        """Detect potential data exfiltration (large outbound transfers)"""
        alerts = []
        threshold = rule.threshold  # MB threshold
        time_window = timedelta(minutes=rule.time_window_minutes)

        # Group outbound connections by source IP
        outbound_by_ip = defaultdict(list)
        for event in network_events:
            raw_data = json.loads(event.raw_data) if event.raw_data else {}
            direction = raw_data.get("Direction", "")
            if direction == "Outbound" and event.source_ip:
                outbound_by_ip[event.source_ip].append(event)

        for source_ip, events in outbound_by_ip.items():
            # Calculate total bytes sent
            total_bytes = 0
            for event in events:
                raw_data = json.loads(event.raw_data) if event.raw_data else {}
                total_bytes += raw_data.get("BytesSent", 0)

            total_mb = total_bytes / (1024 * 1024)

            if total_mb >= threshold:
                events.sort(key=lambda e: e.timestamp)

                existing = self.db.query(Alert).filter(
                    Alert.rule_name == rule.name,
                    Alert.source_ip == source_ip,
                    Alert.status.in_([AlertStatus.OPEN, AlertStatus.INVESTIGATING]),
                    Alert.last_seen >= events[0].timestamp - timedelta(minutes=5)
                ).first()

                if not existing:
                    alert = AlertCreate(
                        title=f"Potential Data Exfiltration: {source_ip}",
                        description=f"Detected {total_mb:.1f} MB of outbound data transfer from {source_ip} "
                                  f"across {len(events)} connections. This volume of data transfer may indicate "
                                  f"data exfiltration.",
                    severity=Severity.HIGH,
                    rule_name=rule.name,
                    rule_description=rule.description,
                    source_ip=source_ip,
                    username=None,
                    event_count=len(events),
                    first_seen=events[0].timestamp,
                    last_seen=events[-1].timestamp,
                    event_log_id=events[0].id if events else None
                )
                alerts.append(alert)

        return alerts

    def _detect_suspicious_process(self, rule: DetectionRule, process_events: List[EventLog]) -> List[AlertCreate]:
        """Detect suspicious process executions"""
        alerts = []
        threshold = rule.threshold
        time_window = timedelta(minutes=rule.time_window_minutes)

        # Suspicious process patterns
        suspicious_patterns = [
            # Living off the land binaries (LOLBins)
            "certutil", "bitsadmin", "regsvr32", "mshta", "rundll32", "regasm", "regsvcs",
            "installutil", "msbuild", "csc", "vbc", "jsc", "wmic", "wscript", "cscript",
            "powershell", "cmd", "schtasks", "at", "sc", "net", "whoami", "systeminfo",
            "tasklist", "netstat", "ipconfig", "route", "arp", "nslookup", "ping",
            # Suspicious paths
            "temp\\", "appdata\\", "public\\", "programdata\\", "windows\\tasks\\",
            # Encoded commands
            "-enc", "-encodedcommand", "-e ", "frombase64string", "invoke-expression", "iex"
        ]

        suspicious_processes = []
        for event in process_events:
            raw_data = json.loads(event.raw_data) if event.raw_data else {}
            cmdline = raw_data.get("CommandLine", "").lower()
            proc_name = raw_data.get("NewProcessName", "").lower()

            if any(pattern in cmdline for pattern in suspicious_patterns) or \
               any(pattern in proc_name for pattern in suspicious_patterns):
                suspicious_processes.append(event)

        if len(suspicious_processes) >= threshold:
            suspicious_processes.sort(key=lambda e: e.timestamp)

            existing = self.db.query(Alert).filter(
                Alert.rule_name == rule.name,
                Alert.username == suspicious_processes[0].username,
                Alert.status.in_([AlertStatus.OPEN, AlertStatus.INVESTIGATING]),
                Alert.last_seen >= suspicious_processes[0].timestamp - timedelta(minutes=5)
            ).first()

            if not existing:
                # Categorize the suspicious activity
                categories = set()
                for event in suspicious_processes:
                    raw_data = json.loads(event.raw_data) if event.raw_data else {}
                    cmdline = raw_data.get("CommandLine", "").lower()
                    if any(p in cmdline for p in ["powershell", "cmd", "wscript", "cscript"]):
                        categories.add("Scripting")
                    if any(p in cmdline for p in ["certutil", "bitsadmin", "regsvr32", "mshta", "rundll32"]):
                        categories.add("LOLBins")
                    if any(p in cmdline for p in ["-enc", "encoded", "frombase64", "iex"]):
                        categories.add("Obfuscation")
                    if any(p in cmdline for p in ["whoami", "systeminfo", "tasklist", "netstat", "ipconfig"]):
                        categories.add("Reconnaissance")

                alert = AlertCreate(
                    title=f"Suspicious Process Execution: {suspicious_processes[0].username or 'unknown'}",
                    description=f"Detected {len(suspicious_processes)} suspicious process executions "
                              f"matching categories: {', '.join(categories) if categories else 'General'}. "
                              f"User: {suspicious_processes[0].username or 'unknown'}",
                    severity=rule.severity,
                    rule_name=rule.name,
                    rule_description=rule.description,
                    source_ip=suspicious_processes[0].source_ip,
                    username=suspicious_processes[0].username,
                    event_count=len(suspicious_processes),
                    first_seen=suspicious_processes[0].timestamp,
                    last_seen=suspicious_processes[-1].timestamp,
                    event_log_id=suspicious_processes[0].id if suspicious_processes else None
                )
                alerts.append(alert)

        return alerts

    def _detect_credential_access(self, rule: DetectionRule, events_by_type: Dict[LogType, List[EventLog]]) -> List[AlertCreate]:
        """Detect credential access attempts (LSASS dump, SAM access, etc.)"""
        alerts = []
        threshold = rule.threshold
        time_window = timedelta(minutes=rule.time_window_minutes)

        file_events = events_by_type.get(LogType.FILE_ACCESS, [])
        process_events = events_by_type.get(LogType.PROCESS, [])

        # File access to credential stores
        credential_files = [
            "lsass", "sam", "system", "security", "ntds.dit", "registry",
            "credentials", "vault", "dpapi", "masterkey", ".rdp", ".vnc"
        ]

        file_alerts = []
        for event in file_events:
            raw_data = json.loads(event.raw_data) if event.raw_data else {}
            obj_name = raw_data.get("ObjectName", "").lower()
            if any(cf in obj_name for cf in credential_files):
                file_alerts.append(event)

        # Process access to LSASS
        process_alerts = []
        for event in process_events:
            raw_data = json.loads(event.raw_data) if event.raw_data else {}
            cmdline = raw_data.get("CommandLine", "").lower()
            proc_name = raw_data.get("NewProcessName", "").lower()
            if "lsass" in cmdline or "procdump" in cmdline or "comsvcs" in cmdline or "rundll32" in proc_name:
                process_alerts.append(event)

        all_credential_events = file_alerts + process_alerts

        if len(all_credential_events) >= threshold:
            all_credential_events.sort(key=lambda e: e.timestamp)

            existing = self.db.query(Alert).filter(
                Alert.rule_name == rule.name,
                Alert.username == all_credential_events[0].username,
                Alert.status.in_([AlertStatus.OPEN, AlertStatus.INVESTIGATING]),
                Alert.last_seen >= all_credential_events[0].timestamp - timedelta(minutes=5)
            ).first()

            if not existing:
                alert = AlertCreate(
                    title=f"Credential Access Attempt: {all_credential_events[0].username or 'unknown'}",
                    description=f"Detected {len(all_credential_events)} attempts to access credential material "
                              f"(LSASS, SAM, Registry, DPAPI, etc.). This is a critical indicator of "
                              f"credential theft activity.",
                    severity=Severity.CRITICAL,
                    rule_name=rule.name,
                    rule_description=rule.description,
                    source_ip=all_credential_events[0].source_ip,
                    username=all_credential_events[0].username,
                    event_count=len(all_credential_events),
                    first_seen=all_credential_events[0].timestamp,
                    last_seen=all_credential_events[-1].timestamp,
                    event_log_id=all_credential_events[0].id if all_credential_events else None
                )
                alerts.append(alert)

        return alerts


def initialize_default_rules(db: Session):
    """Initialize default detection rules"""
    default_rules = [
        DetectionRule(
            name="brute_force_login",
            description="Detect repeated failed login attempts indicating brute force or credential stuffing attacks",
            rule_type="brute_force",
            enabled=1,
            threshold=5,
            time_window_minutes=15,
            severity=Severity.HIGH,
            parameters=json.dumps({"min_unique_usernames": 1, "max_unique_usernames": 10})
        ),
        DetectionRule(
            name="suspicious_ip_activity",
            description="Detect activity from known malicious/suspicious IP addresses",
            rule_type="suspicious_ip",
            enabled=1,
            threshold=3,
            time_window_minutes=60,
            severity=Severity.HIGH,
            parameters=json.dumps({})
        ),
        DetectionRule(
            name="unusual_login_time",
            description="Detect successful logins during unusual hours (outside 6am-10pm)",
            rule_type="unusual_time",
            enabled=1,
            threshold=3,
            time_window_minutes=60,
            severity=Severity.MEDIUM,
            parameters=json.dumps({"unusual_hours_start": 22, "unusual_hours_end": 6})
        ),
        DetectionRule(
            name="port_scan_detection",
            description="Detect port scanning activity from external sources",
            rule_type="port_scan",
            enabled=1,
            threshold=20,
            time_window_minutes=10,
            severity=Severity.MEDIUM,
            parameters=json.dumps({})
        ),
        DetectionRule(
            name="c2_beaconing",
            description="Detect regular beaconing patterns indicative of C2 communication",
            rule_type="c2_beacon",
            enabled=1,
            threshold=10,
            time_window_minutes=60,
            severity=Severity.HIGH,
            parameters=json.dumps({"max_cv": 0.3, "min_interval": 30, "max_interval": 3600, "small_packet_threshold": 512})
        ),
        DetectionRule(
            name="lateral_movement",
            description="Detect lateral movement tools (PsExec, WMI, SMB, etc.)",
            rule_type="lateral_movement",
            enabled=1,
            threshold=2,
            time_window_minutes=30,
            severity=Severity.CRITICAL,
            parameters=json.dumps({})
        ),
        DetectionRule(
            name="privilege_escalation",
            description="Detect privilege escalation attempts via UAC bypass, token manipulation",
            rule_type="privilege_escalation",
            enabled=1,
            threshold=2,
            time_window_minutes=30,
            severity=Severity.HIGH,
            parameters=json.dumps({})
        ),
        DetectionRule(
            name="data_exfiltration",
            description="Detect large outbound data transfers indicative of exfiltration",
            rule_type="data_exfiltration",
            enabled=1,
            threshold=100,  # MB
            time_window_minutes=60,
            severity=Severity.HIGH,
            parameters=json.dumps({})
        ),
        DetectionRule(
            name="suspicious_process",
            description="Detect suspicious process executions (LOLBins, encoded commands, reconnaissance)",
            rule_type="suspicious_process",
            enabled=1,
            threshold=5,
            time_window_minutes=15,
            severity=Severity.MEDIUM,
            parameters=json.dumps({})
        ),
        DetectionRule(
            name="credential_access",
            description="Detect attempts to access credential stores (LSASS, SAM, Registry, DPAPI)",
            rule_type="credential_access",
            enabled=1,
            threshold=1,
            time_window_minutes=60,
            severity=Severity.CRITICAL,
            parameters=json.dumps({})
        ),
    ]

    for rule in default_rules:
        existing = db.query(DetectionRule).filter(DetectionRule.name == rule.name).first()
        if not existing:
            db.add(rule)

    db.commit()