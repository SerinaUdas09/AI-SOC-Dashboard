"""Dashboard statistics API endpoints"""
from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session
from sqlalchemy import func, desc, and_
from typing import List, Dict, Any
from datetime import datetime, timedelta
import json

from ..database import get_db
from ..models import EventLog, Alert, Incident, DashboardStats, LogType, Severity, AlertStatus
from ..schemas import DashboardStatsResponse
from ..detection import DetectionEngine, initialize_default_rules
from ..core.security import require_viewer, require_analyst, require_admin
from ..core.rate_limiter import limiter

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/stats", response_model=DashboardStatsResponse)
@limiter.limit("60/minute")
def get_dashboard_stats(
    request: Request,
    hours: int = Query(24, ge=1, le=168),
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get comprehensive dashboard statistics"""
    since = datetime.utcnow() - timedelta(hours=hours)

    # Event stats
    total_events = db.query(func.count(EventLog.id)).filter(EventLog.timestamp >= since).scalar()

    # Alert stats
    total_alerts = db.query(func.count(Alert.id)).filter(Alert.timestamp >= since).scalar()

    critical_alerts = db.query(func.count(Alert.id)).filter(
        and_(Alert.timestamp >= since, Alert.severity == Severity.CRITICAL)
    ).scalar()

    high_alerts = db.query(func.count(Alert.id)).filter(
        and_(Alert.timestamp >= since, Alert.severity == Severity.HIGH)
    ).scalar()

    medium_alerts = db.query(func.count(Alert.id)).filter(
        and_(Alert.timestamp >= since, Alert.severity == Severity.MEDIUM)
    ).scalar()

    low_alerts = db.query(func.count(Alert.id)).filter(
        and_(Alert.timestamp >= since, Alert.severity == Severity.LOW)
    ).scalar()

    # Unique IPs
    unique_ips = db.query(func.count(func.distinct(EventLog.source_ip))).filter(
        and_(EventLog.timestamp >= since, EventLog.source_ip.isnot(None))
    ).scalar()

    # Failed logins
    failed_logins = db.query(func.count(EventLog.id)).filter(
        and_(
            EventLog.timestamp >= since,
            EventLog.log_type == LogType.LOGIN,
            EventLog.event_id == "4625"
        )
    ).scalar()

    # Blocked connections
    blocked_connections = db.query(func.count(EventLog.id)).filter(
        and_(
            EventLog.timestamp >= since,
            EventLog.log_type == LogType.FIREWALL,
            EventLog.severity.in_([Severity.MEDIUM, Severity.HIGH, Severity.CRITICAL])
        )
    ).scalar()

    return DashboardStatsResponse(
        total_events_24h=total_events,
        total_alerts_24h=total_alerts,
        critical_alerts_24h=critical_alerts,
        high_alerts_24h=high_alerts,
        medium_alerts_24h=medium_alerts,
        low_alerts_24h=low_alerts,
        unique_source_ips_24h=unique_ips or 0,
        failed_logins_24h=failed_logins,
        blocked_connections_24h=blocked_connections,
        timestamp=datetime.utcnow()
    )


@router.get("/charts/events-by-hour")
@limiter.limit("60/minute")
def get_events_by_hour(
    request: Request,
    hours: int = Query(24, ge=1, le=168),
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get event count by hour for charting"""
    since = datetime.utcnow() - timedelta(hours=hours)

    # Get events grouped by hour
    events = db.query(EventLog).filter(EventLog.timestamp >= since).all()

    # Group by hour
    hourly_counts = {}
    for event in events:
        hour_key = event.timestamp.replace(minute=0, second=0, microsecond=0)
        hourly_counts[hour_key] = hourly_counts.get(hour_key, 0) + 1

    # Fill in missing hours with 0
    result = []
    current = datetime.utcnow().replace(minute=0, second=0, microsecond=0)
    for i in range(hours):
        hour = current - timedelta(hours=i)
        result.append({
            "hour": hour.isoformat(),
            "count": hourly_counts.get(hour, 0)
        })

    result.reverse()  # Chronological order
    return result


@router.get("/charts/events-by-type")
@limiter.limit("60/minute")
def get_events_by_type(
    request: Request,
    hours: int = Query(24, ge=1, le=168),
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get event count by type for charting"""
    since = datetime.utcnow() - timedelta(hours=hours)

    results = db.query(
        EventLog.log_type,
        func.count(EventLog.id)
    ).filter(EventLog.timestamp >= since).group_by(EventLog.log_type).all()

    return [{"type": r[0].value, "count": r[1]} for r in results]


@router.get("/charts/alerts-by-severity")
@limiter.limit("60/minute")
def get_alerts_by_severity(
    request: Request,
    hours: int = Query(24, ge=1, le=168),
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get alert count by severity for charting"""
    since = datetime.utcnow() - timedelta(hours=hours)

    results = db.query(
        Alert.severity,
        func.count(Alert.id)
    ).filter(Alert.timestamp >= since).group_by(Alert.severity).all()

    # Ensure all severities are represented
    severity_order = [Severity.CRITICAL, Severity.HIGH, Severity.MEDIUM, Severity.LOW, Severity.INFO]
    result_dict = {r[0]: r[1] for r in results}

    return [{"severity": s.value, "count": result_dict.get(s, 0)} for s in severity_order]


@router.get("/charts/top-source-ips")
@limiter.limit("60/minute")
def get_top_source_ips(
    request: Request,
    hours: int = Query(24, ge=1, le=168),
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get top source IPs by event count"""
    since = datetime.utcnow() - timedelta(hours=hours)

    results = db.query(
        EventLog.source_ip,
        func.count(EventLog.id).label('count')
    ).filter(
        and_(EventLog.timestamp >= since, EventLog.source_ip.isnot(None))
    ).group_by(EventLog.source_ip).order_by(desc('count')).limit(limit).all()

    return [{"ip": r[0], "count": r[1]} for r in results]


@router.get("/charts/top-alert-rules")
@limiter.limit("60/minute")
def get_top_alert_rules(
    request: Request,
    hours: int = Query(24, ge=1, le=168),
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get top alert rules by trigger count"""
    since = datetime.utcnow() - timedelta(hours=hours)

    results = db.query(
        Alert.rule_name,
        func.count(Alert.id).label('count')
    ).filter(Alert.timestamp >= since).group_by(Alert.rule_name).order_by(desc('count')).limit(limit).all()

    return [{"rule": r[0], "count": r[1]} for r in results]


@router.get("/charts/alert-timeline")
@limiter.limit("60/minute")
def get_alert_timeline(
    request: Request,
    hours: int = Query(24, ge=1, le=168),
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get alert timeline grouped by hour and severity"""
    since = datetime.utcnow() - timedelta(hours=hours)

    alerts = db.query(Alert).filter(Alert.timestamp >= since).all()

    # Group by hour and severity
    timeline = {}
    for alert in alerts:
        hour_key = alert.timestamp.replace(minute=0, second=0, microsecond=0)
        if hour_key not in timeline:
            timeline[hour_key] = {s.value: 0 for s in Severity}
        timeline[hour_key][alert.severity.value] += 1

    # Fill in missing hours
    result = []
    current = datetime.utcnow().replace(minute=0, second=0, microsecond=0)
    for i in range(hours):
        hour = current - timedelta(hours=i)
        data = timeline.get(hour, {s.value: 0 for s in Severity})
        data["hour"] = hour.isoformat()
        result.append(data)

    result.reverse()
    return result


@router.get("/recent-alerts")
@limiter.limit("60/minute")
def get_recent_alerts(
    request: Request,
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get most recent alerts for dashboard"""
    alerts = db.query(Alert).order_by(desc(Alert.timestamp)).limit(limit).all()

    return [
        {
            "id": a.id,
            "title": a.title,
            "severity": a.severity.value,
            "status": a.status.value,
            "timestamp": a.timestamp.isoformat(),
            "source_ip": a.source_ip,
            "username": a.username,
            "rule_name": a.rule_name
        }
        for a in alerts
    ]


@router.get("/open-incidents")
@limiter.limit("60/minute")
def get_open_incidents(
    request: Request,
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get open incidents for dashboard"""
    incidents = db.query(Incident).filter(
        Incident.status.in_([AlertStatus.OPEN, AlertStatus.INVESTIGATING])
    ).order_by(desc(Incident.timestamp)).limit(limit).all()

    return [
        {
            "id": i.id,
            "title": i.title,
            "severity": i.severity.value,
            "status": i.status.value,
            "timestamp": i.timestamp.isoformat(),
            "alert_count": len(json.loads(i.alert_ids)) if i.alert_ids else 0
        }
        for i in incidents
    ]


@router.post("/refresh-stats")
@limiter.limit("5/minute")
def refresh_dashboard_stats(
    request: Request,
    db: Session = Depends(get_db),
    current_user = Depends(require_admin)
):
    """Manually refresh cached dashboard statistics (admin only)"""
    # This would update the DashboardStats table in a production system
    # For now, just return current stats
    stats = get_dashboard_stats(request=request, hours=24, db=db, current_user=current_user)
    return {"message": "Statistics refreshed", "stats": stats}


@router.post("/initialize")
@limiter.limit("5/minute")
def initialize_dashboard(
    request: Request,
    db: Session = Depends(get_db),
    current_user = Depends(require_admin)
):
    """Initialize dashboard with default rules and sample data (admin only)"""
    # Initialize detection rules
    initialize_default_rules(db)

    # Generate sample events if database is empty
    event_count = db.query(func.count(EventLog.id)).scalar()
    if event_count == 0:
        from ..synthetic_data import generate_event_logs, generate_attack_scenario_brute_force, generate_attack_scenario_port_scan, generate_attack_scenario_c2_beacon, generate_attack_scenario_lateral_movement

        events = generate_event_logs(count=2000, days_back=7, attack_scenarios=True)
        db.bulk_save_objects(events)
        db.commit()

        # Run detection
        engine = DetectionEngine(db)
        alert_creates = engine.analyze_events(events)

        for alert_create in alert_creates:
            alert = Alert(**alert_create.model_dump())
            db.add(alert)

        db.commit()

        return {"message": "Dashboard initialized with sample data", "events": len(events), "alerts": len(alert_creates)}

    return {"message": "Dashboard already has data", "events": event_count}