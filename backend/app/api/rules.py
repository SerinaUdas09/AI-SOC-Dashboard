"""Detection rules API endpoints"""
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session
from sqlalchemy import desc
from typing import List, Optional
import json

from ..database import get_db
from ..models import DetectionRule, Severity
from ..schemas import DetectionRuleResponse, DetectionRuleCreate, DetectionRuleUpdate
from ..core.security import require_viewer, require_analyst, require_admin
from ..core.rate_limiter import limiter

router = APIRouter(prefix="/api/rules", tags=["rules"])


@router.get("/", response_model=List[DetectionRuleResponse])
@limiter.limit("60/minute")
def get_rules(
    request: Request,
    enabled_only: bool = Query(False),
    rule_type: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get all detection rules"""
    query = db.query(DetectionRule)

    if enabled_only:
        query = query.filter(DetectionRule.enabled == 1)
    if rule_type:
        query = query.filter(DetectionRule.rule_type == rule_type)

    rules = query.order_by(DetectionRule.name).all()
    return rules


@router.get("/{rule_id}", response_model=DetectionRuleResponse)
@limiter.limit("60/minute")
def get_rule(
    request: Request,
    rule_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get a specific detection rule"""
    rule = db.query(DetectionRule).filter(DetectionRule.id == rule_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    return rule


@router.post("/", response_model=DetectionRuleResponse)
@limiter.limit("20/minute")
def create_rule(
    request: Request,
    rule: DetectionRuleCreate,
    db: Session = Depends(get_db),
    current_user = Depends(require_analyst)
):
    """Create a new detection rule"""
    # Check for duplicate name
    existing = db.query(DetectionRule).filter(DetectionRule.name == rule.name).first()
    if existing:
        raise HTTPException(status_code=400, detail="Rule with this name already exists")

    db_rule = DetectionRule(
        name=rule.name,
        description=rule.description,
        rule_type=rule.rule_type,
        enabled=1 if rule.enabled else 0,
        threshold=rule.threshold,
        time_window_minutes=rule.time_window_minutes,
        severity=rule.severity,
        parameters=json.dumps(rule.parameters) if rule.parameters else None
    )
    db.add(db_rule)
    db.commit()
    db.refresh(db_rule)
    return db_rule


@router.patch("/{rule_id}", response_model=DetectionRuleResponse)
@limiter.limit("20/minute")
def update_rule(
    request: Request,
    rule_id: int,
    update: DetectionRuleUpdate,
    db: Session = Depends(get_db),
    current_user = Depends(require_analyst)
):
    """Update a detection rule"""
    rule = db.query(DetectionRule).filter(DetectionRule.id == rule_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")

    if update.description is not None:
        rule.description = update.description
    if update.enabled is not None:
        rule.enabled = 1 if update.enabled else 0
    if update.threshold is not None:
        rule.threshold = update.threshold
    if update.time_window_minutes is not None:
        rule.time_window_minutes = update.time_window_minutes
    if update.severity is not None:
        rule.severity = update.severity
    if update.parameters is not None:
        rule.parameters = json.dumps(update.parameters)

    rule.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(rule)
    return rule


@router.delete("/{rule_id}")
@limiter.limit("10/minute")
def delete_rule(
    request: Request,
    rule_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_admin)
):
    """Delete a detection rule"""
    rule = db.query(DetectionRule).filter(DetectionRule.id == rule_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")

    db.delete(rule)
    db.commit()
    return {"message": "Rule deleted"}


@router.post("/{rule_id}/toggle")
@limiter.limit("20/minute")
def toggle_rule(
    request: Request,
    rule_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_analyst)
):
    """Enable/disable a detection rule"""
    rule = db.query(DetectionRule).filter(DetectionRule.id == rule_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")

    rule.enabled = 0 if rule.enabled else 1
    rule.updated_at = datetime.utcnow()
    db.commit()
    return {"enabled": bool(rule.enabled), "message": f"Rule {'enabled' if rule.enabled else 'disabled'}"}


@router.get("/types/list")
@limiter.limit("60/minute")
def get_rule_types(
    request: Request,
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Get list of available rule types"""
    types = db.query(DetectionRule.rule_type).distinct().all()
    return [t[0] for t in types]


