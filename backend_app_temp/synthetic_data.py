"""Synthetic security log generator for Windows environments"""
import random
import json
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional
from faker import Faker

from .models import EventLog, LogType, Severity

fake = Faker()

# Windows Event IDs for different log types
WINDOWS_LOGON_EVENTS = {
    4624: "An account was successfully logged on",
    4625: "An account failed to log on",
    4634: "An account was logged off",
    4647: "User initiated logoff",
    4672: "Special privileges assigned to new logon",
    4720: "A user account was created",
    4722: "A user account was enabled",
    4723: "An attempt was made to change an account's password",
    4724: "An attempt was made to reset an account's password",
    4725: "A user account was disabled",
    4726: "A user account was deleted",
    4738: "A user account was changed",
    4740: "A user account was locked out",
    4767: "A user account was unlocked",
    4776: "The domain controller attempted to validate the credentials for an account",
}

FIREWALL_EVENTS = {
    2002: "Windows Filtering Platform permitted a connection",
    2003: "Windows Filtering Platform blocked a connection",
    2004: "Windows Filtering Platform permitted an application",
    2005: "Windows Filtering Platform blocked an application",
    5152: "Windows Filtering Platform blocked a packet",
    5153: "A more restrictive Windows Filtering Platform filter has blocked a packet",
    5157: "Windows Filtering Platform blocked a connection",
}

NETWORK_EVENTS = {
    5156: "Windows Filtering Platform permitted a connection",
    5158: "Windows Filtering Platform permitted a bind",
    5159: "Windows Filtering Platform blocked a bind",
}

PROCESS_EVENTS = {
    4688: "A new process has been created",
    4689: "A process has exited",
    4697: "A service was installed in the system",
    4698: "A scheduled task was created",
    4699: "A scheduled task was deleted",
    4700: "A scheduled task was enabled",
    4701: "A scheduled task was disabled",
    4702: "A scheduled task was updated",
}

FILE_EVENTS = {
    4663: "An attempt was made to access an object",
    4656: "A handle to an object was requested",
    4658: "The handle to an object was closed",
    4660: "An object was deleted",
    4670: "Permissions on an object were changed",
}

# Common Windows usernames
WINDOWS_USERS = [
    "Administrator", "SYSTEM", "LOCAL SERVICE", "NETWORK SERVICE",
    "john.doe", "jane.smith", "mike.wilson", "sarah.jones",
    "david.brown", "lisa.davis", "robert.miller", "amanda.wilson",
    "james.taylor", "jennifer.anderson", "michael.thomas", "elizabeth.jackson"
]

# Suspicious usernames for attack simulation
SUSPICIOUS_USERS = [
    "admin", "administrator", "root", "test", "guest", "user",
    "backup", "service", "sql", "oracle", "mysql", "postgres",
    "ftp", "ssh", "telnet", "web", "www", "http", "api"
]

# Internal IP ranges
INTERNAL_IPS = [
    "192.168.1.", "192.168.0.", "10.0.0.", "10.0.1.", "172.16.0.", "172.16.1."
]

# External suspicious IPs (for attack simulation)
SUSPICIOUS_IPS = [
    "185.220.101.", "45.77.56.", "103.224.182.", "194.147.140.", "91.219.194.",
    "23.227.198.", "185.106.121.", "46.29.195.", "193.37.57.", "89.248.174."
]

# Legitimate external IPs
LEGITIMATE_EXTERNAL_IPS = [
    "8.8.8.", "1.1.1.", "208.67.222.", "9.9.9.", "149.112.112.",
    "20.20.20.", "84.200.69.", "84.200.70.", "185.12.94.", "185.12.95."
]

# Common Windows processes
WINDOWS_PROCESSES = [
    "C:\\Windows\\System32\\svchost.exe",
    "C:\\Windows\\System32\\lsass.exe",
    "C:\\Windows\\System32\\winlogon.exe",
    "C:\\Windows\\System32\\csrss.exe",
    "C:\\Windows\\System32\\services.exe",
    "C:\\Windows\\System32\\spoolsv.exe",
    "C:\\Windows\\System32\\taskhostw.exe",
    "C:\\Windows\\explorer.exe",
    "C:\\Program Files\\Windows Defender\\MsMpEng.exe",
    "C:\\Windows\\System32\\wbem\\WmiPrvSE.exe",
    "C:\\Program Files\\Microsoft Office\\root\\Office16\\WINWORD.EXE",
    "C:\\Program Files\\Microsoft Office\\root\\Office16\\EXCEL.EXE",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Mozilla Firefox\\firefox.exe",
    "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
    "C:\\Windows\\System32\\cmd.exe",
    "C:\\Windows\\System32\\notepad.exe",
    "C:\\Windows\\System32\\calc.exe",
]

# Suspicious processes for attack simulation
SUSPICIOUS_PROCESSES = [
    "C:\\Windows\\Temp\\malware.exe",
    "C:\\Users\\Public\\Downloads\\evil.exe",
    "C:\\Temp\\backdoor.exe",
    "C:\\Windows\\System32\\rundll32.exe",
    "C:\\Windows\\System32\\regsvr32.exe",
    "C:\\Windows\\System32\\mshta.exe",
    "C:\\Windows\\System32\\wscript.exe",
    "C:\\Windows\\System32\\cscript.exe",
    "C:\\Windows\\System32\\certutil.exe",
    "C:\\Windows\\System32\\bitsadmin.exe",
]

# Logon types
LOGON_TYPES = {
    2: "Interactive (local logon)",
    3: "Network (network logon)",
    4: "Batch (scheduled task)",
    5: "Service (service account)",
    7: "Unlock (workstation unlock)",
    8: "NetworkCleartext (cleartext network logon)",
    9: "NewCredentials (RunAs with different credentials)",
    10: "RemoteInteractive (RDP)",
    11: "CachedInteractive (cached credentials)",
}

# Failure reasons for 4625
FAILURE_REASONS = {
    0xC0000064: "User logon with misspelled or bad user account",
    0xC000006A: "User logon with misspelled or bad password",
    0xC000006D: "Logon failure: unknown user name or bad password",
    0xC000006E: "User logon outside allowed hours",
    0xC000006F: "User logon from unauthorized workstation",
    0xC0000070: "User logon with expired password",
    0xC0000071: "User logon to account disabled",
    0xC0000072: "User logon with expired account",
    0xC000015B: "The user has not been granted the requested logon type",
    0xC000018C: "The logon request failed because the trust relationship between the primary domain and the trusted domain failed",
    0xC0000192: "An attempt was made to logon, but the Netlogon service was not started",
    0xC0000193: "The user's account has expired",
    0xC0000224: "User logon with changed password required",
    0xC0000225: "User logon with account locked out",
    0xC0000234: "User logon with account disabled",
    0xC00002EE: "Failure: Account locked out",
}

# Ports for network events
COMMON_PORTS = [80, 443, 22, 21, 25, 53, 110, 143, 993, 995, 3389, 445, 139, 135, 5985, 5986]
SUSPICIOUS_PORTS = [4444, 31337, 12345, 54321, 6667, 6668, 6669, 3128, 8080, 8443, 9999, 1337, 4443]


def generate_internal_ip() -> str:
    """Generate a random internal IP address"""
    prefix = random.choice(INTERNAL_IPS)
    return prefix + str(random.randint(1, 254))


def generate_external_ip(suspicious: bool = False) -> str:
    """Generate a random external IP address"""
    if suspicious:
        prefix = random.choice(SUSPICIOUS_IPS)
    else:
        prefix = random.choice(LEGITIMATE_EXTERNAL_IPS)
    return prefix + str(random.randint(1, 254))


def generate_username(suspicious: bool = False) -> str:
    """Generate a username"""
    if suspicious:
        return random.choice(SUSPICIOUS_USERS)
    return random.choice(WINDOWS_USERS)


def generate_login_event(timestamp: datetime, suspicious: bool = False) -> EventLog:
    """Generate a Windows login event (Event ID 4624/4625)"""
    is_failure = suspicious or random.random() < 0.15  # 15% failure rate normally, higher for suspicious
    event_id = "4625" if is_failure else "4624"

    username = generate_username(suspicious)
    source_ip = generate_external_ip(suspicious) if random.random() < 0.7 else generate_internal_ip()

    logon_type = random.choice(list(LOGON_TYPES.keys()))
    if suspicious:
        # Brute force often uses network logon (3) or remote interactive (10)
        logon_type = random.choice([3, 10, 8])

    failure_reason = None
    if is_failure:
        failure_reason = random.choice(list(FAILURE_REASONS.keys()))

    raw_data = {
        "EventID": int(event_id),
        "SubjectUserSid": f"S-1-5-18",
        "SubjectUserName": "SYSTEM",
        "SubjectDomainName": "WORKSTATION",
        "SubjectLogonId": f"0x{random.randint(100000, 999999):X}",
        "TargetUserSid": f"S-1-5-21-{random.randint(1000000000, 9999999999)}-{random.randint(1000, 9999)}-{random.randint(1000, 9999)}-{random.randint(1000, 9999)}",
        "TargetUserName": username,
        "TargetDomainName": "WORKSTATION",
        "TargetLogonId": f"0x{random.randint(100000, 999999):X}",
        "LogonType": logon_type,
        "LogonProcessName": "NtLmSsp" if logon_type == 3 else "User32",
        "AuthenticationPackageName": "NTLM" if logon_type == 3 else "Negotiate",
        "WorkstationName": f"WORKSTATION-{random.randint(1, 50):03d}",
        "SourceNetworkAddress": source_ip,
        "SourcePort": random.randint(1024, 65535),
    }

    if is_failure:
        raw_data["Status"] = hex(failure_reason)
        raw_data["SubStatus"] = "0x0"
        raw_data["FailureReason"] = FAILURE_REASONS[failure_reason]

    message = WINDOWS_LOGON_EVENTS[int(event_id)]
    if is_failure:
        message += f" - {FAILURE_REASONS[failure_reason]}"
    message += f" (Logon Type: {LOGON_TYPES[logon_type]})"

    severity = Severity.HIGH if is_failure and suspicious else (Severity.MEDIUM if is_failure else Severity.INFO)

    return EventLog(
        timestamp=timestamp,
        log_type=LogType.LOGIN,
        source_ip=source_ip,
        destination_ip=generate_internal_ip(),
        username=username,
        event_id=event_id,
        message=message,
        raw_data=json.dumps(raw_data),
        severity=severity
    )


def generate_firewall_event(timestamp: datetime, suspicious: bool = False) -> EventLog:
    """Generate a Windows Firewall event"""
    is_blocked = suspicious or random.random() < 0.3
    event_id = "5152" if is_blocked else "5156"

    source_ip = generate_external_ip(suspicious) if random.random() < 0.8 else generate_internal_ip()
    dest_ip = generate_internal_ip()

    if suspicious:
        dest_port = random.choice(SUSPICIOUS_PORTS)
    else:
        dest_port = random.choice(COMMON_PORTS)

    protocol = random.choice(["TCP", "UDP"])
    direction = "Inbound" if random.random() < 0.8 else "Outbound"

    raw_data = {
        "EventID": int(event_id),
        "SourceAddress": source_ip,
        "SourcePort": random.randint(1024, 65535),
        "DestAddress": dest_ip,
        "DestPort": dest_port,
        "Protocol": 6 if protocol == "TCP" else 17,
        "Direction": direction,
        "Action": "Block" if is_blocked else "Allow",
        "FilterRTID": f"{random.randint(100000, 999999)}",
        "LayerRTID": f"{random.randint(100000, 999999)}",
        "AppName": random.choice(WINDOWS_PROCESSES) if not suspicious else random.choice(SUSPICIOUS_PROCESSES),
    }

    message = f"Windows Filtering Platform {'blocked' if is_blocked else 'permitted'} a {protocol} connection from {source_ip}:{raw_data['SourcePort']} to {dest_ip}:{dest_port}"

    severity = Severity.HIGH if is_blocked and suspicious else (Severity.MEDIUM if is_blocked else Severity.LOW)

    return EventLog(
        timestamp=timestamp,
        log_type=LogType.FIREWALL,
        source_ip=source_ip,
        destination_ip=dest_ip,
        username=None,
        event_id=event_id,
        message=message,
        raw_data=json.dumps(raw_data),
        severity=severity
    )


def generate_network_event(timestamp: datetime, suspicious: bool = False) -> EventLog:
    """Generate a network connection event"""
    source_ip = generate_external_ip(suspicious) if random.random() < 0.6 else generate_internal_ip()
    dest_ip = generate_internal_ip() if random.random() < 0.7 else generate_external_ip(suspicious)

    if suspicious:
        dest_port = random.choice(SUSPICIOUS_PORTS)
    else:
        dest_port = random.choice(COMMON_PORTS)

    protocol = random.choice(["TCP", "UDP"])
    bytes_sent = random.randint(64, 1048576)
    bytes_received = random.randint(64, 1048576)

    if suspicious:
        # C2-like patterns: small regular packets
        bytes_sent = random.randint(64, 512)
        bytes_received = random.randint(64, 512)

    raw_data = {
        "EventID": 5156,
        "SourceAddress": source_ip,
        "SourcePort": random.randint(1024, 65535),
        "DestAddress": dest_ip,
        "DestPort": dest_port,
        "Protocol": 6 if protocol == "TCP" else 17,
        "BytesSent": bytes_sent,
        "BytesReceived": bytes_received,
        "PacketsSent": random.randint(1, 1000),
        "PacketsReceived": random.randint(1, 1000),
        "Direction": "Outbound" if source_ip.startswith(("192.168.", "10.0.", "172.16.")) else "Inbound",
    }

    message = f"Network connection: {source_ip}:{raw_data['SourcePort']} -> {dest_ip}:{dest_port} ({protocol}) - {bytes_sent} bytes sent, {bytes_received} bytes received"

    severity = Severity.MEDIUM if suspicious else Severity.INFO

    return EventLog(
        timestamp=timestamp,
        log_type=LogType.NETWORK,
        source_ip=source_ip,
        destination_ip=dest_ip,
        username=None,
        event_id="5156",
        message=message,
        raw_data=json.dumps(raw_data),
        severity=severity
    )


def generate_process_event(timestamp: datetime, suspicious: bool = False) -> EventLog:
    """Generate a process creation event (Event ID 4688)"""
    if suspicious:
        process_path = random.choice(SUSPICIOUS_PROCESSES)
        parent_process = random.choice(["C:\\Windows\\System32\\cmd.exe", "C:\\Windows\\System32\\powershell.exe", "C:\\Windows\\System32\\wscript.exe"])
        command_line = f"{process_path} -enc {fake.sha256()[:64]}"
    else:
        process_path = random.choice(WINDOWS_PROCESSES)
        parent_process = random.choice(WINDOWS_PROCESSES)
        command_line = process_path

    raw_data = {
        "EventID": 4688,
        "SubjectUserSid": f"S-1-5-21-{random.randint(1000000000, 9999999999)}-{random.randint(1000, 9999)}-{random.randint(1000, 9999)}-{random.randint(1000, 9999)}",
        "SubjectUserName": generate_username(suspicious),
        "SubjectDomainName": "WORKSTATION",
        "SubjectLogonId": f"0x{random.randint(100000, 999999):X}",
        "NewProcessId": random.randint(1000, 65535),
        "NewProcessName": process_path,
        "TokenElevationType": "%%1936" if random.random() < 0.1 else "%%1938",
        "ProcessId": random.randint(1000, 65535),
        "CommandLine": command_line,
        "ParentProcessName": parent_process,
        "CreatorProcessId": random.randint(1000, 65535),
    }

    message = f"Process created: {process_path} (PID: {raw_data['NewProcessId']}) by {parent_process}"
    if suspicious:
        message += f" - Command: {command_line[:100]}"

    severity = Severity.HIGH if suspicious else Severity.INFO

    return EventLog(
        timestamp=timestamp,
        log_type=LogType.PROCESS,
        source_ip=None,
        destination_ip=None,
        username=raw_data["SubjectUserName"],
        event_id="4688",
        message=message,
        raw_data=json.dumps(raw_data),
        severity=severity
    )


def generate_file_access_event(timestamp: datetime, suspicious: bool = False) -> EventLog:
    """Generate a file access event (Event ID 4663)"""
    if suspicious:
        object_path = random.choice([
            "C:\\Windows\\System32\\config\\SAM",
            "C:\\Windows\\System32\\config\\SYSTEM",
            "C:\\Windows\\System32\\drivers\\etc\\hosts",
            "C:\\Users\\Administrator\\.ssh\\id_rsa",
            "C:\\inetpub\\wwwroot\\web.config",
            "C:\\Program Files\\Microsoft SQL Server\\MSSQL15.MSSQLSERVER\\MSSQL\\DATA\\master.mdf",
        ])
        access_mask = "0x10000000"  # Generic all
    else:
        object_path = random.choice([
            "C:\\Users\\john.doe\\Documents\\report.docx",
            "C:\\Users\\jane.smith\\Desktop\\budget.xlsx",
            "C:\\Windows\\Logs\\WindowsUpdate.log",
            "C:\\Program Files\\App\\config.json",
            "C:\\Temp\\temp_file.tmp",
        ])
        access_mask = random.choice(["0x10000000", "0x80000000", "0x20000000", "0x40000000"])

    raw_data = {
        "EventID": 4663,
        "SubjectUserSid": f"S-1-5-21-{random.randint(1000000000, 9999999999)}-{random.randint(1000, 9999)}-{random.randint(1000, 9999)}-{random.randint(1000, 9999)}",
        "SubjectUserName": generate_username(suspicious),
        "SubjectDomainName": "WORKSTATION",
        "SubjectLogonId": f"0x{random.randint(100000, 999999):X}",
        "ObjectServer": "Security",
        "ObjectType": "File",
        "ObjectName": object_path,
        "HandleId": f"0x{random.randint(1000, 9999):X}",
        "AccessList": access_mask,
        "AccessMask": access_mask,
        "ProcessId": random.randint(1000, 65535),
        "ProcessName": random.choice(WINDOWS_PROCESSES) if not suspicious else random.choice(SUSPICIOUS_PROCESSES),
    }

    message = f"File access: {raw_data['SubjectUserName']} accessed {object_path} via {raw_data['ProcessName']}"

    severity = Severity.HIGH if suspicious else Severity.INFO

    return EventLog(
        timestamp=timestamp,
        log_type=LogType.FILE_ACCESS,
        source_ip=None,
        destination_ip=None,
        username=raw_data["SubjectUserName"],
        event_id="4663",
        message=message,
        raw_data=json.dumps(raw_data),
        severity=severity
    )


def generate_event_logs(
    count: int = 1000,
    days_back: int = 7,
    attack_scenarios: bool = True
) -> List[EventLog]:
    """Generate synthetic event logs with optional attack scenarios"""
    events = []
    end_time = datetime.utcnow()
    start_time = end_time - timedelta(days=days_back)

    # Calculate time distribution - more events during business hours
    for i in range(count):
        # Weight towards business hours (8am-6pm)
        hour_weight = 1.0
        random_hour = random.random() * 24
        if 8 <= random_hour <= 18:
            hour_weight = 3.0
        elif 0 <= random_hour <= 6:
            hour_weight = 0.3

        # Generate timestamp with weighted distribution
        time_offset = random.random() * (days_back * 24 * 3600)
        timestamp = start_time + timedelta(seconds=time_offset)

        # Determine if this should be a suspicious event
        is_suspicious = attack_scenarios and random.random() < 0.08  # 8% suspicious events

        # Choose log type with weighted distribution
        log_type_weights = [
            (LogType.LOGIN, 0.35),
            (LogType.FIREWALL, 0.25),
            (LogType.NETWORK, 0.20),
            (LogType.PROCESS, 0.10),
            (LogType.FILE_ACCESS, 0.10),
        ]

        rand = random.random()
        cumulative = 0
        selected_type = LogType.LOGIN
        for log_type, weight in log_type_weights:
            cumulative += weight
            if rand <= cumulative:
                selected_type = log_type
                break

        # Generate event based on type
        if selected_type == LogType.LOGIN:
            event = generate_login_event(timestamp, is_suspicious)
        elif selected_type == LogType.FIREWALL:
            event = generate_firewall_event(timestamp, is_suspicious)
        elif selected_type == LogType.NETWORK:
            event = generate_network_event(timestamp, is_suspicious)
        elif selected_type == LogType.PROCESS:
            event = generate_process_event(timestamp, is_suspicious)
        else:
            event = generate_file_access_event(timestamp, is_suspicious)

        events.append(event)

    # Sort by timestamp
    events.sort(key=lambda x: x.timestamp)
    return events


def generate_attack_scenario_brute_force(
    start_time: datetime,
    target_ip: str,
    target_user: str,
    attempts: int = 20
) -> List[EventLog]:
    """Generate a brute force attack scenario"""
    events = []
    for i in range(attempts):
        timestamp = start_time + timedelta(seconds=random.randint(1, 300))
        event = generate_login_event(timestamp, suspicious=True)
        event.source_ip = target_ip
        event.username = target_user
        event.destination_ip = generate_internal_ip()
        event.raw_data = json.dumps({
            **json.loads(event.raw_data),
            "SourceNetworkAddress": target_ip,
            "TargetUserName": target_user,
        })
        event.message = f"Failed login attempt {i+1}/{attempts} for user {target_user} from {target_ip}"
        event.severity = Severity.HIGH
        events.append(event)
    return events


def generate_attack_scenario_port_scan(
    start_time: datetime,
    source_ip: str,
    target_subnet: str = "192.168.1.",
    ports_scanned: int = 50
) -> List[EventLog]:
    """Generate a port scanning scenario"""
    events = []
    for i in range(ports_scanned):
        timestamp = start_time + timedelta(seconds=random.randint(1, 60))
        target_ip = target_subnet + str(random.randint(1, 254))
        port = random.choice(SUSPICIOUS_PORTS + COMMON_PORTS)

        event = generate_firewall_event(timestamp, suspicious=True)
        event.source_ip = source_ip
        event.destination_ip = target_ip
        event.raw_data = json.dumps({
            **json.loads(event.raw_data),
            "SourceAddress": source_ip,
            "DestAddress": target_ip,
            "DestPort": port,
            "Action": "Block",
        })
        event.message = f"Port scan detected: {source_ip} -> {target_ip}:{port} (BLOCKED)"
        event.severity = Severity.MEDIUM
        events.append(event)
    return events


def generate_attack_scenario_c2_beacon(
    start_time: datetime,
    source_ip: str,
    c2_ip: str,
    beacons: int = 30,
    interval: int = 300
) -> List[EventLog]:
    """Generate a C2 beaconing scenario"""
    events = []
    for i in range(beacons):
        timestamp = start_time + timedelta(seconds=i * interval + random.randint(-30, 30))

        event = generate_network_event(timestamp, suspicious=True)
        event.source_ip = source_ip
        event.destination_ip = c2_ip
        event.raw_data = json.dumps({
            **json.loads(event.raw_data),
            "SourceAddress": source_ip,
            "DestAddress": c2_ip,
            "DestPort": 443,
            "BytesSent": random.randint(64, 256),
            "BytesReceived": random.randint(64, 256),
        })
        event.message = f"C2 beacon: {source_ip} -> {c2_ip}:443 (HTTPS)"
        event.severity = Severity.HIGH
        events.append(event)
    return events


def generate_attack_scenario_lateral_movement(
    start_time: datetime,
    source_ip: str,
    targets: List[str],
    username: str
) -> List[EventLog]:
    """Generate lateral movement scenario"""
    events = []

    # Initial successful login
    event = generate_login_event(start_time, suspicious=False)
    event.source_ip = source_ip
    event.username = username
    event.destination_ip = targets[0]
    event.raw_data = json.dumps({
        **json.loads(event.raw_data),
        "SourceNetworkAddress": source_ip,
        "TargetUserName": username,
    })
    event.message = f"Successful lateral movement login: {username} from {source_ip} to {targets[0]}"
    event.severity = Severity.HIGH
    events.append(event)

    # Process execution on target
    for target in targets[1:]:
        timestamp = start_time + timedelta(minutes=random.randint(1, 10))
        event = generate_process_event(timestamp, suspicious=True)
        event.username = username
        event.raw_data = json.dumps({
            **json.loads(event.raw_data),
            "SubjectUserName": username,
            "NewProcessName": "C:\\Windows\\System32\\psexec.exe",
            "CommandLine": f"psexec.exe \\\\{target} cmd.exe",
        })
        event.message = f"Lateral movement: PsExec from {source_ip} to {target} as {username}"
        event.severity = Severity.CRITICAL
        events.append(event)

    return events