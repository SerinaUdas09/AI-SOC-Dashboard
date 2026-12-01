"""Event log API endpoints"""
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session
from sqlalchemy import desc, func, and_, or_
from typing import List, Optional
from datetime import datetime, timedelta

from ..database import get_db
from ..models import EventLog, LogType, Severity
from ..schemas import EventLogResponse, EventLogFilter
from ..core.security import require_viewer, require_analyst, require_admin
from ..core.rate_limiter import limiter

router = APIRouter(prefix="/api/events", tags=["events"])


@router.get("/")
@limiter.limit("60/minute")
def get_events(
    request: Request,
    log_type: Optional[LogType] = None,
    source_ip: Optional[str] = None,
    username: Optional[str] = None,
    event_id: Optional[str] = None,
    severity: Optional[Severity] = None,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    limit: int = Query(100, le=1000),
    offset: int = Query(0, ge=0),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, le=1000),
    sort_by: str = Query("timestamp"),
    sort_order: str = Query("desc"),
    search: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get filtered event logs with pagination"""
    query = db.query(EventLog)

    if log_type:
        query = query.filter(EventLog.log_type == log_type)
    if source_ip:
        query = query.filter(EventLog.source_ip.ilike(f"%{source_ip}%"))
    if username:
        query = query.filter(EventLog.username.ilike(f"%{username}%"))
    if event_id:
        query = query.filter(EventLog.event_id == event_id)
    if severity:
        query = query.filter(EventLog.severity == severity)
    if start_time:
        query = query.filter(EventLog.timestamp >= start_time)
    if end_time:
        query = query.filter(EventLog.timestamp <= end_time)
    if search:
        query = query.filter(
            or_(
                EventLog.message.ilike(f"%{search}%"),
                EventLog.source_ip.ilike(f"%{search}%"),
                EventLog.username.ilike(f"%{search}%"),
                EventLog.event_id.ilike(f"%{search}%"),
            )
        )

    total = query.count()

    # Use page/page_size (frontend uses these params)
    effective_offset = (page - 1) * page_size
    effective_limit = page_size

    # Apply sorting
    sort_column = getattr(EventLog, sort_by, EventLog.timestamp)
    if sort_order.lower() == "desc":
        query = query.order_by(desc(sort_column))
    else:
        query = query.order_by(sort_column)

    events = query.offset(effective_offset).limit(effective_limit).all()
    event_data = [EventLogResponse.model_validate(event, from_attributes=True).model_dump() for event in events]

    return {
        "items": event_data,
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/stats/summary")
@limiter.limit("60/minute")
def get_event_stats(
    request: Request,
    hours: int = Query(24, ge=1, le=168),
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get event statistics for the last N hours"""
    since = datetime.utcnow() - timedelta(hours=hours)

    total = db.query(func.count(EventLog.id)).filter(EventLog.timestamp >= since).scalar()

    by_type = db.query(
        EventLog.log_type,
        func.count(EventLog.id)
    ).filter(EventLog.timestamp >= since).group_by(EventLog.log_type).all()

    by_severity = db.query(
        EventLog.severity,
        func.count(EventLog.id)
    ).filter(EventLog.timestamp >= since).group_by(EventLog.severity).all()

    unique_ips = db.query(func.count(func.distinct(EventLog.source_ip))).filter(
        and_(EventLog.timestamp >= since, EventLog.source_ip.isnot(None))
    ).scalar()

    failed_logins = db.query(func.count(EventLog.id)).filter(
        and_(
            EventLog.timestamp >= since,
            EventLog.log_type == LogType.LOGIN,
            EventLog.event_id == "4625"
        )
    ).scalar()

    blocked_connections = db.query(func.count(EventLog.id)).filter(
        and_(
            EventLog.timestamp >= since,
            EventLog.log_type == LogType.FIREWALL,
            EventLog.severity.in_([Severity.MEDIUM, Severity.HIGH, Severity.CRITICAL])
        )
    ).scalar()

    return {
        "total_events": total,
        "by_type": {t.value: c for t, c in by_type},
        "by_severity": {s.value: c for s, c in by_severity},
        "unique_source_ips": unique_ips,
        "failed_logins": failed_logins,
        "blocked_connections": blocked_connections,
        "time_range_hours": hours
    }


@router.get("/live-feed")
@limiter.limit("120/minute")
def get_live_feed(
    request: Request,
    limit: int = Query(50, le=200),
    since: Optional[datetime] = None,
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get recent events for live feed"""
    query = db.query(EventLog).order_by(desc(EventLog.timestamp))

    if since:
        query = query.filter(EventLog.timestamp > since)

    events = query.limit(limit).all()
    return [EventLogResponse.model_validate(event, from_attributes=True).model_dump() for event in events]


@router.post("/generate")
@limiter.limit("10/minute")
def generate_synthetic_events(
    request: Request,
    count: int = Query(100, ge=1, le=5000),
    days_back: int = Query(7, ge=1, le=30),
    attack_scenarios: bool = True,
    db: Session = Depends(get_db),
    current_user = Depends(require_analyst)
):
    """Generate synthetic security events"""
    from ..synthetic_data import generate_event_logs, generate_attack_scenario_brute_force, generate_attack_scenario_port_scan, generate_attack_scenario_c2_beacon, generate_attack_scenario_lateral_movement

    events = generate_event_logs(count=count, days_back=days_back, attack_scenarios=attack_scenarios)

    # Add specific attack scenarios for demonstration
    if attack_scenarios:
        base_time = datetime.utcnow() - timedelta(hours=2)

        # Brute force scenario
        bf_events = generate_attack_scenario_brute_force(
            base_time, "185.220.101.42", "administrator", 15
        )
        events.extend(bf_events)

        # Port scan scenario
        ps_events = generate_attack_scenario_port_scan(
            base_time + timedelta(minutes=30), "45.77.56.123"
        )
        events.extend(ps_events)

        # C2 beacon scenario
        c2_events = generate_attack_scenario_c2_beacon(
            base_time + timedelta(hours=1), "192.168.1.50", "194.147.140.88", 20
        )
        events.extend(c2_events)

        # Lateral movement scenario
        lm_events = generate_attack_scenario_lateral_movement(
            base_time + timedelta(hours=2), "192.168.1.50",
            ["192.168.1.10", "192.168.1.20", "192.168.1.30"], "john.doe"
        )
        events.extend(lm_events)

    # Bulk insert
    db.bulk_save_objects(events)
    db.commit()

    return {"generated": len(events), "message": f"Generated {len(events)} synthetic events"}


@router.delete("/clear")
@limiter.limit("5/minute")
def clear_events(
    request: Request,
    db: Session = Depends(get_db),
    current_user = Depends(require_admin)
):
    """Clear all events (admin only)"""
    count = db.query(EventLog).count()
    db.query(EventLog).delete()
    db.commit()
    return {"deleted": count}