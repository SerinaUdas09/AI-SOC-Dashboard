"""Pydantic schemas for API validation"""
from pydantic import BaseModel, Field, field_validator, model_validator
from typing import Optional, List, Dict, Any
from datetime import datetime
from enum import Enum


class LogType(str, Enum):
    LOGIN = "login"
    FIREWALL = "firewall"
    NETWORK = "network"
    PROCESS = "process"
    FILE_ACCESS = "file_access"


class Severity(str, Enum):
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    INFO = "info"


class AlertStatus(str, Enum):
    OPEN = "open"
    INVESTIGATING = "investigating"
    RESOLVED = "resolved"
    FALSE_POSITIVE = "false_positive"


# Event Log schemas
class EventLogBase(BaseModel):
    log_type: LogType
    source_ip: Optional[str] = None
    destination_ip: Optional[str] = None
    username: Optional[str] = None
    event_id: Optional[str] = None
    message: Optional[str] = None
    raw_data: Optional[Dict[str, Any]] = None
    severity: Severity = Severity.INFO


class EventLogCreate(EventLogBase):
    pass


class EventLogResponse(EventLogBase):
    id: int
    timestamp: datetime

    @model_validator(mode='before')
    @classmethod
    def parse_raw_data(cls, data):
        """Parse raw_data JSON string to dict when loading from ORM"""
        if hasattr(data, 'raw_data') and isinstance(data.raw_data, str):
            try:
                import json
                data.raw_data = json.loads(data.raw_data)
            except (json.JSONDecodeError, TypeError):
                data.raw_data = None
        elif isinstance(data, dict) and 'raw_data' in data and isinstance(data['raw_data'], str):
            try:
                import json
                data['raw_data'] = json.loads(data['raw_data'])
            except (json.JSONDecodeError, TypeError):
                data['raw_data'] = None
        return data

    class Config:
        from_attributes = True


# Alert schemas
class AlertBase(BaseModel):
    title: str
    description: str
    severity: Severity
    rule_name: str
    rule_description: str
    source_ip: Optional[str] = None
    username: Optional[str] = None
    event_count: int = 1


class AlertCreate(AlertBase):
    event_log_id: Optional[int] = None


class AlertUpdate(BaseModel):
    status: Optional[AlertStatus] = None
    assigned_to: Optional[str] = None
    resolution_notes: Optional[str] = None


class AlertResponse(AlertBase):
    id: int
    timestamp: datetime
    status: AlertStatus
    first_seen: datetime
    last_seen: datetime
    ai_explanation: Optional[str] = None
    assigned_to: Optional[str] = None
    resolved_at: Optional[datetime] = None
    resolution_notes: Optional[str] = None
    event_log_id: Optional[int] = None

    class Config:
        from_attributes = True


# Incident schemas
class IncidentBase(BaseModel):
    title: str
    description: str
    severity: Severity
    alert_ids: List[int] = []


class IncidentCreate(IncidentBase):
    pass


class IncidentUpdate(BaseModel):
    status: Optional[AlertStatus] = None
    assigned_to: Optional[str] = None
    resolution_summary: Optional[str] = None


class IncidentResponse(IncidentBase):
    id: int
    timestamp: datetime
    status: AlertStatus
    assigned_to: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    resolved_at: Optional[datetime] = None
    resolution_summary: Optional[str] = None
    ai_summary: Optional[str] = None

    class Config:
        from_attributes = True


# Detection Rule schemas
class DetectionRuleBase(BaseModel):
    name: str
    description: str
    rule_type: str
    enabled: bool = True
    threshold: int = 5
    time_window_minutes: int = 15
    severity: Severity = Severity.MEDIUM
    parameters: Optional[Dict[str, Any]] = None


class DetectionRuleCreate(DetectionRuleBase):
    pass


class DetectionRuleUpdate(BaseModel):
    description: Optional[str] = None
    enabled: Optional[bool] = None
    threshold: Optional[int] = None
    time_window_minutes: Optional[int] = None
    severity: Optional[Severity] = None
    parameters: Optional[Dict[str, Any]] = None


class DetectionRuleResponse(DetectionRuleBase):
    id: int
    created_at: datetime
    updated_at: datetime

    @field_validator('parameters', mode='before')
    @classmethod
    def parse_parameters(cls, v):
        if isinstance(v, str):
            try:
                import json
                return json.loads(v)
            except (json.JSONDecodeError, TypeError):
                return None
        return v

    class Config:
        from_attributes = True


# Dashboard Stats schemas
class DashboardStatsResponse(BaseModel):
    total_events_24h: int
    total_alerts_24h: int
    critical_alerts_24h: int
    high_alerts_24h: int
    medium_alerts_24h: int
    low_alerts_24h: int
    unique_source_ips_24h: int
    failed_logins_24h: int
    blocked_connections_24h: int
    timestamp: datetime

    class Config:
        from_attributes = True


# Search and filter schemas
class EventLogFilter(BaseModel):
    log_type: Optional[LogType] = None
    source_ip: Optional[str] = None
    username: Optional[str] = None
    event_id: Optional[str] = None
    severity: Optional[Severity] = None
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    limit: int = 100
    offset: int = 0


class AlertFilter(BaseModel):
    severity: Optional[Severity] = None
    status: Optional[AlertStatus] = None
    rule_name: Optional[str] = None
    source_ip: Optional[str] = None
    username: Optional[str] = None
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    limit: int = 100
    offset: int = 0


# AI Explanation schema
class AIExplanationRequest(BaseModel):
    alert_id: int
    context: Optional[str] = None


class AIExplanationResponse(BaseModel):
    alert_id: int
    explanation: str
    confidence: float
    model_used: str


# Report generation schema
class IncidentReportRequest(BaseModel):
    incident_id: int
    format: str = "pdf"  # pdf, html, json


class IncidentReportResponse(BaseModel):
    incident_id: int
    report_url: str
    generated_at: datetime