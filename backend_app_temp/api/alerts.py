"""Alert API endpoints"""
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session
from sqlalchemy import desc, func, and_, or_
from typing import List, Optional
from datetime import datetime, timedelta

from ..database import get_db
from ..models import Alert, AlertStatus, Severity, EventLog
from ..schemas import AlertResponse, AlertCreate, AlertUpdate, AlertFilter
from ..detection import DetectionEngine
from ..ai_explanation import get_ai_engine
from ..core.security import require_viewer, require_analyst, require_admin
from ..core.rate_limiter import limiter

router = APIRouter(prefix="/api/alerts", tags=["alerts"])


@router.get("/")
@limiter.limit("60/minute")
def get_alerts(
    request: Request,
    severity: Optional[Severity] = None,
    status: Optional[AlertStatus] = None,
    rule_name: Optional[str] = None,
    source_ip: Optional[str] = None,
    username: Optional[str] = None,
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
    """Get filtered alerts with pagination"""
    query = db.query(Alert)

    if severity:
        query = query.filter(Alert.severity == severity)
    if status:
        query = query.filter(Alert.status == status)
    if rule_name:
        query = query.filter(Alert.rule_name.ilike(f"%{rule_name}%"))
    if source_ip:
        query = query.filter(Alert.source_ip.ilike(f"%{source_ip}%"))
    if username:
        query = query.filter(Alert.username.ilike(f"%{username}%"))
    if start_time:
        query = query.filter(Alert.timestamp >= start_time)
    if end_time:
        query = query.filter(Alert.timestamp <= end_time)
    if search:
        query = query.filter(
            or_(
                Alert.title.ilike(f"%{search}%"),
                Alert.description.ilike(f"%{search}%"),
                Alert.source_ip.ilike(f"%{source_ip}%"),
                Alert.username.ilike(f"%{username}%"),
                Alert.rule_name.ilike(f"%{search}%"),
            )
        )

    total = query.count()

    # Use page/page_size if provided, otherwise limit/offset
    effective_offset = offset if offset > 0 else (page - 1) * page_size
    effective_limit = limit if offset > 0 else page_size

    # Apply sorting
    sort_column = getattr(Alert, sort_by, Alert.timestamp)
    if sort_order.lower() == "desc":
        query = query.order_by(desc(sort_column))
    else:
        query = query.order_by(sort_column)

    alerts = query.offset(effective_offset).limit(effective_limit).all()
    return {
        "items": alerts,
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/stats/summary")
@limiter.limit("60/minute")
def get_alert_stats(
    request: Request,
    hours: int = Query(24, ge=1, le=168),
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get alert statistics for the last N hours"""
    since = datetime.utcnow() - timedelta(hours=hours)

    total = db.query(func.count(Alert.id)).filter(Alert.timestamp >= since).scalar()

    by_severity = db.query(
        Alert.severity,
        func.count(Alert.id)
    ).filter(Alert.timestamp >= since).group_by(Alert.severity).all()

    by_status = db.query(
        Alert.status,
        func.count(Alert.id)
    ).filter(Alert.timestamp >= since).group_by(Alert.status).all()

    by_rule = db.query(
        Alert.rule_name,
        func.count(Alert.id)
    ).filter(Alert.timestamp >= since).group_by(Alert.rule_name).all()

    return {
        "total_alerts": total,
        "by_severity": {s.value: c for s, c in by_severity},
        "by_status": {s.value: c for s, c in by_status},
        "by_rule": {r: c for r, c in by_rule},
        "time_range_hours": hours
    }


@router.get("/{alert_id}", response_model=AlertResponse)
@limiter.limit("60/minute")
def get_alert(
    request: Request,
    alert_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get a specific alert by ID"""
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    return alert


@router.get("/{alert_id}/events")
@limiter.limit("60/minute")
def get_alert_events(
    request: Request,
    alert_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get events related to an alert"""
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    # Get events from the same time window and source
    events = db.query(EventLog).filter(
        and_(
            EventLog.timestamp >= alert.first_seen - timedelta(minutes=5),
            EventLog.timestamp <= alert.last_seen + timedelta(minutes=5),
            or_(
                EventLog.source_ip == alert.source_ip,
                EventLog.username == alert.username
            ) if alert.source_ip or alert.username else False
        )
    ).order_by(EventLog.timestamp).all()

    return events


@router.get("/{alert_id}/explain")
@limiter.limit("30/minute")
def explain_alert(
    request: Request,
    alert_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get AI explanation for an alert"""
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    # Get related events
    related_events = db.query(EventLog).filter(
        and_(
            EventLog.timestamp >= alert.first_seen - timedelta(minutes=5),
            EventLog.timestamp <= alert.last_seen + timedelta(minutes=5),
            or_(
                EventLog.source_ip == alert.source_ip,
                EventLog.username == alert.username
            ) if alert.source_ip or alert.username else False
        )
    ).order_by(EventLog.timestamp).limit(20).all()

    # Generate explanation
    ai_engine = get_ai_engine()
    explanation = ai_engine.explain_alert(alert, related_events)

    # Update alert with explanation if not present
    if not alert.ai_explanation:
        alert.ai_explanation = explanation.explanation
        db.commit()

    return explanation


@router.post("/{alert_id}/explain")
@limiter.limit("10/minute")
def generate_alert_explanation(
    request: Request,
    alert_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_analyst)
):
    """Force generate AI explanation for an alert"""
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    related_events = db.query(EventLog).filter(
        and_(
            EventLog.timestamp >= alert.first_seen - timedelta(minutes=5),
            EventLog.timestamp <= alert.last_seen + timedelta(minutes=5),
            or_(
                EventLog.source_ip == alert.source_ip,
                EventLog.username == alert.username
            ) if alert.source_ip or alert.username else False
        )
    ).order_by(EventLog.timestamp).limit(20).all()

    ai_engine = get_ai_engine()
    explanation = ai_engine.explain_alert(alert, related_events)

    # Always update
    alert.ai_explanation = explanation.explanation
    db.commit()

    return explanation


@router.patch("/{alert_id}", response_model=AlertResponse)
@limiter.limit("30/minute")
def update_alert(
    request: Request,
    alert_id: int,
    update: AlertUpdate,
    db: Session = Depends(get_db),
    current_user = Depends(require_analyst)
):
    """Update alert status, assignment, or resolution"""
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    if update.status is not None:
        alert.status = update.status
        if update.status == AlertStatus.RESOLVED:
            alert.resolved_at = datetime.utcnow()
    if update.assigned_to is not None:
        alert.assigned_to = update.assigned_to
    if update.resolution_notes is not None:
        alert.resolution_notes = update.resolution_notes

    db.commit()
    db.refresh(alert)
    return alert


@router.post("/analyze")
@limiter.limit("10/minute")
def analyze_events(
    request: Request,
    hours: int = Query(24, ge=1, le=168),
    db: Session = Depends(get_db),
    current_user = Depends(require_analyst)
):
    """Run detection engine on recent events"""
    since = datetime.utcnow() - timedelta(hours=hours)

    events = db.query(EventLog).filter(EventLog.timestamp >= since).all()

    engine = DetectionEngine(db)
    alert_creates = engine.analyze_events(events)

    created = 0
    for alert_create in alert_creates:
        alert = Alert(**alert_create.model_dump())
        db.add(alert)
        created += 1

    db.commit()

    return {"analyzed_events": len(events), "alerts_created": created}


@router.delete("/clear")
@limiter.limit("5/minute")
def clear_alerts(
    request: Request,
    db: Session = Depends(get_db),
    current_user = Depends(require_admin)
):
    """Clear all alerts (admin only)"""
    count = db.query(Alert).count()
    db.query(Alert).delete()
    db.commit()
    return {"deleted": count}