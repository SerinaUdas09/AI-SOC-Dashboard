"""Database models for SOC Dashboard"""
from sqlalchemy import Column, Integer, String, DateTime, Text, Enum, Float, Index, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime
import enum
from .database import Base


class LogType(str, enum.Enum):
    """Types of security logs"""
    LOGIN = "login"
    FIREWALL = "firewall"
    NETWORK = "network"
    PROCESS = "process"
    FILE_ACCESS = "file_access"


class Severity(str, enum.Enum):
    """Alert severity levels"""
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    INFO = "info"


class AlertStatus(str, enum.Enum):
    """Alert status"""
    OPEN = "open"
    INVESTIGATING = "investigating"
    RESOLVED = "resolved"
    FALSE_POSITIVE = "false_positive"


class UserRole(str, enum.Enum):
    """User roles for RBAC"""
    ADMIN = "admin"
    ANALYST = "analyst"
    VIEWER = "viewer"


class EventLog(Base):
    """Security event logs"""
    __tablename__ = "event_logs"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)
    log_type = Column(Enum(LogType), index=True)
    source_ip = Column(String(45), index=True)
    destination_ip = Column(String(45), index=True)
    username = Column(String(100), index=True)
    event_id = Column(String(50), index=True)
    message = Column(Text)
    raw_data = Column(Text)  # JSON string of raw event data
    severity = Column(Enum(Severity), default=Severity.INFO)

    # Relationships
    alerts = relationship("Alert", back_populates="event_log")


class Alert(Base):
    """Security alerts generated from detection rules"""
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)
    title = Column(String(200), index=True)
    description = Column(Text)
    severity = Column(Enum(Severity), index=True)
    status = Column(Enum(AlertStatus), default=AlertStatus.OPEN, index=True)
    rule_name = Column(String(100), index=True)
    rule_description = Column(Text)
    source_ip = Column(String(45), index=True)
    username = Column(String(100), index=True)
    event_count = Column(Integer, default=1)
    first_seen = Column(DateTime, default=datetime.utcnow)
    last_seen = Column(DateTime, default=datetime.utcnow)
    ai_explanation = Column(Text, nullable=True)
    assigned_to = Column(String(100), nullable=True)
    resolved_at = Column(DateTime, nullable=True)
    resolution_notes = Column(Text, nullable=True)

    # Foreign key to event log
    event_log_id = Column(Integer, ForeignKey("event_logs.id"), nullable=True)
    event_log = relationship("EventLog", back_populates="alerts")


class Incident(Base):
    """Security incidents (grouped alerts)"""
    __tablename__ = "incidents"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)
    title = Column(String(200), index=True)
    description = Column(Text)
    severity = Column(Enum(Severity), index=True)
    status = Column(Enum(AlertStatus), default=AlertStatus.OPEN, index=True)
    alert_ids = Column(Text)  # JSON array of alert IDs
    assigned_to = Column(String(100), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    resolved_at = Column(DateTime, nullable=True)
    resolution_summary = Column(Text, nullable=True)
    ai_summary = Column(Text, nullable=True)


class DetectionRule(Base):
    """Detection rules configuration"""
    __tablename__ = "detection_rules"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, index=True)
    description = Column(Text)
    rule_type = Column(String(50))  # e.g., "brute_force", "suspicious_ip", "unusual_time"
    enabled = Column(Integer, default=1)  # 1 = enabled, 0 = disabled
    threshold = Column(Integer, default=5)
    time_window_minutes = Column(Integer, default=15)
    severity = Column(Enum(Severity), default=Severity.MEDIUM)
    parameters = Column(Text)  # JSON string of additional parameters
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class DashboardStats(Base):
    """Cached dashboard statistics"""
    __tablename__ = "dashboard_stats"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)
    total_events_24h = Column(Integer, default=0)
    total_alerts_24h = Column(Integer, default=0)
    critical_alerts_24h = Column(Integer, default=0)
    high_alerts_24h = Column(Integer, default=0)
    medium_alerts_24h = Column(Integer, default=0)
    low_alerts_24h = Column(Integer, default=0)
    unique_source_ips_24h = Column(Integer, default=0)
    failed_logins_24h = Column(Integer, default=0)
    blocked_connections_24h = Column(Integer, default=0)


class User(Base):
    """User accounts for authentication and RBAC"""
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    username = Column(String(100), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(200), nullable=True)
    role = Column(Enum(UserRole), default=UserRole.VIEWER, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    is_superuser = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
    last_login = Column(DateTime, nullable=True)
    failed_login_attempts = Column(Integer, default=0)
    locked_until = Column(DateTime, nullable=True)