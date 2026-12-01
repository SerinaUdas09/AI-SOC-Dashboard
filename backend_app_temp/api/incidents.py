"""Incident API endpoints"""
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session
from sqlalchemy import desc, func, or_, and_
from typing import List, Optional
from datetime import datetime, timedelta
import json

from ..database import get_db
from ..models import Incident, Alert, AlertStatus, Severity, EventLog
from ..schemas import IncidentResponse, IncidentCreate, IncidentUpdate
from ..ai_explanation import get_ai_engine
from ..core.security import require_viewer, require_analyst, require_admin
from ..core.rate_limiter import limiter

router = APIRouter(prefix="/api/incidents", tags=["incidents"])


@router.get("/")
@limiter.limit("60/minute")
def get_incidents(
    request: Request,
    severity: Optional[Severity] = None,
    status: Optional[AlertStatus] = None,
    limit: int = Query(50, le=200),
    offset: int = Query(0, ge=0),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, le=200),
    sort_by: str = Query("timestamp"),
    sort_order: str = Query("desc"),
    search: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get filtered incidents with pagination"""
    query = db.query(Incident)

    if severity:
        query = query.filter(Incident.severity == severity)
    if status:
        query = query.filter(Incident.status == status)
    if search:
        query = query.filter(
            or_(
                Incident.title.ilike(f"%{search}%"),
                Incident.description.ilike(f"%{search}%"),
            )
        )

    total = query.count()

    # Apply sorting
    sort_column = getattr(Incident, sort_by, Incident.timestamp)
    if sort_order.lower() == "desc":
        query = query.order_by(desc(sort_column))
    else:
        query = query.order_by(sort_column)

    # Use page/page_size
    effective_offset = (page - 1) * page_size
    effective_limit = page_size

    incidents = query.offset(effective_offset).limit(effective_limit).all()
    return {
        "items": incidents,
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/stats/summary")
@limiter.limit("60/minute")
def get_incident_stats(
    request: Request,
    hours: int = Query(168, ge=1, le=720),  # Default 7 days
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get incident statistics"""
    since = datetime.utcnow() - timedelta(hours=hours)

    total = db.query(func.count(Incident.id)).filter(Incident.timestamp >= since).scalar()

    by_severity = db.query(
        Incident.severity,
        func.count(Incident.id)
    ).filter(Incident.timestamp >= since).group_by(Incident.severity).all()

    by_status = db.query(
        Incident.status,
        func.count(Incident.id)
    ).filter(Incident.timestamp >= since).group_by(Incident.status).all()

    open_count = db.query(func.count(Incident.id)).filter(
        and_(Incident.timestamp >= since, Incident.status == AlertStatus.OPEN)
    ).scalar()

    return {
        "total_incidents": total,
        "by_severity": {s.value: c for s, c in by_severity},
        "by_status": {s.value: c for s, c in by_status},
        "open_incidents": open_count,
        "time_range_hours": hours
    }


@router.get("/{incident_id}", response_model=IncidentResponse)
@limiter.limit("60/minute")
def get_incident(
    request: Request,
    incident_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get a specific incident by ID"""
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    return incident


@router.get("/{incident_id}/timeline")
@limiter.limit("60/minute")
def get_incident_timeline(
    request: Request,
    incident_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get timeline of events and alerts for an incident"""
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")

    alert_ids = json.loads(incident.alert_ids) if incident.alert_ids else []

    alerts = db.query(Alert).filter(Alert.id.in_(alert_ids)).order_by(Alert.timestamp).all() if alert_ids else []

    # Get all events related to these alerts
    event_ids = set()
    for alert in alerts:
        if alert.event_log_id:
            event_ids.add(alert.event_log_id)

    events = db.query(EventLog).filter(EventLog.id.in_(event_ids)).order_by(EventLog.timestamp).all() if event_ids else []

    # Build timeline
    timeline = []

    for event in events:
        timeline.append({
            "type": "event",
            "timestamp": event.timestamp.isoformat(),
            "title": f"{event.log_type.value.upper()}: {event.message[:100]}",
            "details": {
                "source_ip": event.source_ip,
                "username": event.username,
                "event_id": event.event_id,
                "severity": event.severity.value
            }
        })

    for alert in alerts:
        timeline.append({
            "type": "alert",
            "timestamp": alert.timestamp.isoformat(),
            "title": f"ALERT: {alert.title}",
            "details": {
                "severity": alert.severity.value,
                "rule": alert.rule_name,
                "source_ip": alert.source_ip,
                "username": alert.username,
                "event_count": alert.event_count,
                "status": alert.status.value
            }
        })

    timeline.sort(key=lambda x: x["timestamp"])

    return {
        "incident_id": incident_id,
        "timeline": timeline
    }


@router.get("/{incident_id}/explain")
@limiter.limit("30/minute")
def explain_incident(
    request: Request,
    incident_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get AI summary for an incident"""
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")

    if incident.ai_summary:
        return {"incident_id": incident_id, "summary": incident.ai_summary, "model_used": "cached"}

    alert_ids = json.loads(incident.alert_ids) if incident.alert_ids else []
    alerts = db.query(Alert).filter(Alert.id.in_(alert_ids)).all() if alert_ids else []

    # Build incident summary
    alert_summaries = []
    for alert in alerts:
        alert_summaries.append(
            f"- [{alert.severity.value.upper()}] {alert.title} ({alert.rule_name}) - "
            f"{alert.event_count} events, {alert.source_ip or 'N/A'}, {alert.username or 'N/A'}"
        )

    ai_engine = get_ai_engine()

    # Use the rules-based engine for incident summary
    if ai_engine.model_type == "rules":
        summary = f"""## Incident Summary: {incident.title}

**Overview:**
This incident comprises {len(alerts)} related alerts with a maximum severity of {incident.severity.value.upper()}.

**Alert Breakdown:**
{chr(10).join(alert_summaries)}

**Timeline:**
First Alert: {min(a.timestamp for a in alerts).strftime('%Y-%m-%d %H:%M:%S') if alerts else 'N/A'}
Last Alert: {max(a.timestamp for a in alerts).strftime('%Y-%m-%d %H:%M:%S') if alerts else 'N/A'}

**Recommended Actions:**
1. Review each alert's AI explanation for detailed analysis
2. Correlate with threat intelligence for involved IPs and users
3. Determine if this represents a single campaign or multiple unrelated events
4. Initiate containment if active compromise is confirmed
5. Document findings and update detection rules as needed"""
    else:
        # Could use AI here for more sophisticated summary
        summary = f"""## Incident Summary: {incident.title}

**Overview:**
This incident comprises {len(alerts)} related alerts with a maximum severity of {incident.severity.value.upper()}.

**Alert Breakdown:**
{chr(10).join(alert_summaries)}

**Timeline:**
First Alert: {min(a.timestamp for a in alerts).strftime('%Y-%m-%d %H:%M:%S') if alerts else 'N/A'}
Last Alert: {max(a.timestamp for a in alerts).strftime('%Y-%m-%d %H:%M:%S') if alerts else 'N/A'}

**Recommended Actions:**
1. Review each alert's AI explanation for detailed analysis
2. Correlate with threat intelligence for involved IPs and users
3. Determine if this represents a single campaign or multiple unrelated events
4. Initiate containment if active compromise is confirmed
5. Document findings and update detection rules as needed"""

    incident.ai_summary = summary
    db.commit()

    return {"incident_id": incident_id, "summary": summary, "model_used": ai_engine.model_type}


@router.post("/", response_model=IncidentResponse)
@limiter.limit("20/minute")
def create_incident(
    request: Request,
    incident: IncidentCreate,
    db: Session = Depends(get_db),
    current_user = Depends(require_analyst)
):
    """Create a new incident from alerts"""
    # Verify alerts exist
    alerts = db.query(Alert).filter(Alert.id.in_(incident.alert_ids)).all() if incident.alert_ids else []
    if incident.alert_ids and len(alerts) != len(incident.alert_ids):
        raise HTTPException(status_code=400, detail="Some alert IDs not found")

    # Determine severity from alerts
    max_severity = incident.severity
    if alerts:
        severity_order = {Severity.LOW: 0, Severity.MEDIUM: 1, Severity.HIGH: 2, Severity.CRITICAL: 3}
        max_severity = max(alerts, key=lambda a: severity_order.get(a.severity, 0)).severity

    db_incident = Incident(
        title=incident.title,
        description=incident.description,
        severity=max_severity,
        alert_ids=json.dumps(incident.alert_ids),
        status=AlertStatus.OPEN
    )
    db.add(db_incident)
    db.commit()
    db.refresh(db_incident)

    # Update alerts to link to incident
    for alert in alerts:
        alert.status = AlertStatus.INVESTIGATING
    db.commit()

    return db_incident


@router.patch("/{incident_id}", response_model=IncidentResponse)
@limiter.limit("30/minute")
def update_incident(
    request: Request,
    incident_id: int,
    update: IncidentUpdate,
    db: Session = Depends(get_db),
    current_user = Depends(require_analyst)
):
    """Update incident status, assignment, or resolution"""
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")

    if update.status is not None:
        incident.status = update.status
        if update.status == AlertStatus.RESOLVED:
            incident.resolved_at = datetime.utcnow()
    if update.assigned_to is not None:
        incident.assigned_to = update.assigned_to
    if update.resolution_summary is not None:
        incident.resolution_summary = update.resolution_summary

    incident.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(incident)
    return incident


@router.post("/auto-create")
@limiter.limit("10/minute")
def auto_create_incidents(
    request: Request,
    hours: int = Query(24, ge=1, le=168),
    min_alerts: int = Query(3, ge=2),
    db: Session = Depends(get_db),
    current_user = Depends(require_analyst)
):
    """Automatically group related alerts into incidents"""
    since = datetime.utcnow() - timedelta(hours=hours)

    # Get open alerts
    alerts = db.query(Alert).filter(
        and_(Alert.timestamp >= since, Alert.status == AlertStatus.OPEN)
    ).order_by(Alert.timestamp).all()

    if len(alerts) < min_alerts:
        return {"created": 0, "message": "Not enough open alerts to create incidents"}

    # Group alerts by source IP and time proximity
    groups = []
    used = set()

    for alert in alerts:
        if alert.id in used:
            continue

        group = [alert]
        used.add(alert.id)

        # Find related alerts (same IP, same user, or close in time)
        for other in alerts:
            if other.id in used:
                continue

            same_ip = alert.source_ip and other.source_ip and alert.source_ip == other.source_ip
            same_user = alert.username and other.username and alert.username == other.username
            close_time = abs((alert.timestamp - other.timestamp).total_seconds()) < 3600  # 1 hour

            if (same_ip or same_user) and close_time:
                group.append(other)
                used.add(other.id)

        if len(group) >= min_alerts:
            groups.append(group)

    created = 0
    for group in groups:
        # Create incident
        alert_ids = [a.id for a in group]
        severity_order = {Severity.LOW: 0, Severity.MEDIUM: 1, Severity.HIGH: 2, Severity.CRITICAL: 3}
        max_sev = max(group, key=lambda a: severity_order.get(a.severity, 0)).severity

        # Generate title
        ips = set(a.source_ip for a in group if a.source_ip)
        users = set(a.username for a in group if a.username)
        rules = set(a.rule_name for a in group)

        title_parts = []
        if ips:
            title_parts.append(f"IP: {', '.join(list(ips)[:2])}")
        if users:
            title_parts.append(f"User: {', '.join(list(users)[:2])}")
        title_parts.append(f"Rules: {', '.join(list(rules)[:2])}")

        incident = Incident(
            title=f"Auto-Incident: {'; '.join(title_parts)}",
            description=f"Automatically grouped {len(group)} related alerts. "
                       f"Source IPs: {', '.join(ips) if ips else 'N/A'}. "
                       f"Users: {', '.join(users) if users else 'N/A'}. "
                       f"Detection Rules: {', '.join(rules)}.",
            severity=max_sev,
            alert_ids=json.dumps(alert_ids),
            status=AlertStatus.OPEN
        )
        db.add(incident)

        # Update alerts
        for alert in group:
            alert.status = AlertStatus.INVESTIGATING

        created += 1

    db.commit()
    return {"created": created, "groups": len(groups)}


@router.delete("/clear")
@limiter.limit("5/minute")
def clear_incidents(
    request: Request,
    db: Session = Depends(get_db),
    current_user = Depends(require_admin)
):
    """Clear all incidents (admin only)"""
    count = db.query(Incident).count()
    db.query(Incident).delete()
    db.commit()
    return {"deleted": count}