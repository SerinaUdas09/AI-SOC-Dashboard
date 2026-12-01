"""Report generation API endpoints"""
from fastapi import APIRouter, Depends, HTTPException, Query, Response, Request
from sqlalchemy.orm import Session
from sqlalchemy import desc, and_
from typing import List, Optional
from datetime import datetime, timedelta
import json
import io

from ..database import get_db
from ..models import Incident, Alert, EventLog, AlertStatus, Severity
from ..ai_explanation import get_ai_engine
from ..core.security import require_viewer, require_analyst, require_admin
from ..core.security import require_viewer, require_analyst, require_admin
from ..core.rate_limiter import limiter

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.get("/incident/{incident_id}")
@limiter.limit("60/minute")
def generate_incident_report(
    request: Request,
    incident_id: int,
    format: str = Query("html", pattern="^(html|json|txt)$"),
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Generate incident report in specified format"""
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")

    alert_ids = json.loads(incident.alert_ids) if incident.alert_ids else []
    alerts = db.query(Alert).filter(Alert.id.in_(alert_ids)).order_by(Alert.timestamp).all() if alert_ids else []

    # Get all related events
    event_ids = set()
    for alert in alerts:
        if alert.event_log_id:
            event_ids.add(alert.event_log_id)
        # Also get events by IP/user/time
        related = db.query(EventLog).filter(
            and_(
                EventLog.timestamp >= alert.first_seen - timedelta(minutes=10),
                EventLog.timestamp <= alert.last_seen + timedelta(minutes=10),
                EventLog.source_ip == alert.source_ip if alert.source_ip else False
            )
        ).all() if alert.source_ip else []
        for e in related:
            event_ids.add(e.id)

    events = db.query(EventLog).filter(EventLog.id.in_(event_ids)).order_by(EventLog.timestamp).all() if event_ids else []

    # Get AI explanations
    ai_engine = get_ai_engine()
    alert_explanations = {}
    for alert in alerts:
        if alert.ai_explanation:
            alert_explanations[alert.id] = alert.ai_explanation
        else:
            related_events = [e for e in events if alert.first_seen - timedelta(minutes=5) <= e.timestamp <= alert.last_seen + timedelta(minutes=5)]
            explanation = ai_engine.explain_alert(alert, related_events)
            alert_explanations[alert.id] = explanation.explanation

    if format == "json":
        return _generate_json_report(incident, alerts, events, alert_explanations)
    elif format == "txt":
        content = _generate_text_report(incident, alerts, events, alert_explanations)
        return Response(content=content, media_type="text/plain", headers={
            "Content-Disposition": f"attachment; filename=incident_{incident_id}_report.txt"
        })
    else:  # html
        content = _generate_html_report(incident, alerts, events, alert_explanations)
        return Response(content=content, media_type="text/html", headers={
            "Content-Disposition": f"attachment; filename=incident_{incident_id}_report.html"
        })


def _generate_json_report(incident: Incident, alerts: List[Alert], events: List[EventLog], explanations: dict) -> dict:
    """Generate JSON format report"""
    return {
        "incident": {
            "id": incident.id,
            "title": incident.title,
            "description": incident.description,
            "severity": incident.severity.value,
            "status": incident.status.value,
            "created_at": incident.created_at.isoformat(),
            "updated_at": incident.updated_at.isoformat(),
            "resolved_at": incident.resolved_at.isoformat() if incident.resolved_at else None,
            "assigned_to": incident.assigned_to,
            "resolution_summary": incident.resolution_summary,
            "ai_summary": incident.ai_summary
        },
        "alerts": [
            {
                "id": a.id,
                "title": a.title,
                "description": a.description,
                "severity": a.severity.value,
                "status": a.status.value,
                "rule_name": a.rule_name,
                "rule_description": a.rule_description,
                "source_ip": a.source_ip,
                "username": a.username,
                "event_count": a.event_count,
                "first_seen": a.first_seen.isoformat(),
                "last_seen": a.last_seen.isoformat(),
                "ai_explanation": explanations.get(a.id, "")
            }
            for a in alerts
        ],
        "events": [
            {
                "id": e.id,
                "timestamp": e.timestamp.isoformat(),
                "log_type": e.log_type.value,
                "source_ip": e.source_ip,
                "destination_ip": e.destination_ip,
                "username": e.username,
                "event_id": e.event_id,
                "message": e.message,
                "severity": e.severity.value
            }
            for e in events
        ],
        "generated_at": datetime.utcnow().isoformat()
    }


def _generate_text_report(incident: Incident, alerts: List[Alert], events: List[EventLog], explanations: dict) -> str:
    """Generate plain text format report"""
    lines = []
    lines.append("=" * 80)
    lines.append(f"INCIDENT REPORT: {incident.title}")
    lines.append("=" * 80)
    lines.append(f"Incident ID: {incident.id}")
    lines.append(f"Severity: {incident.severity.value.upper()}")
    lines.append(f"Status: {incident.status.value.upper()}")
    lines.append(f"Created: {incident.created_at.strftime('%Y-%m-%d %H:%M:%S UTC')}")
    lines.append(f"Updated: {incident.updated_at.strftime('%Y-%m-%d %H:%M:%S UTC')}")
    if incident.resolved_at:
        lines.append(f"Resolved: {incident.resolved_at.strftime('%Y-%m-%d %H:%M:%S UTC')}")
    if incident.assigned_to:
        lines.append(f"Assigned To: {incident.assigned_to}")
    lines.append("")
    lines.append("DESCRIPTION:")
    lines.append(incident.description)
    lines.append("")

    if incident.ai_summary:
        lines.append("AI SUMMARY:")
        lines.append(incident.ai_summary)
        lines.append("")

    lines.append("-" * 80)
    lines.append(f"ALERTS ({len(alerts)} total)")
    lines.append("-" * 80)

    for alert in alerts:
        lines.append(f"\nAlert #{alert.id}: {alert.title}")
        lines.append(f"  Severity: {alert.severity.value.upper()}")
        lines.append(f"  Status: {alert.status.value.upper()}")
        lines.append(f"  Rule: {alert.rule_name}")
        lines.append(f"  Source IP: {alert.source_ip or 'N/A'}")
        lines.append(f"  Username: {alert.username or 'N/A'}")
        lines.append(f"  Event Count: {alert.event_count}")
        lines.append(f"  First Seen: {alert.first_seen.strftime('%Y-%m-%d %H:%M:%S')}")
        lines.append(f"  Last Seen: {alert.last_seen.strftime('%Y-%m-%d %H:%M:%S')}")
        lines.append(f"  Description: {alert.description}")

        if alert.id in explanations:
            lines.append(f"  AI Explanation:")
            for line in explanations[alert.id].split('\n'):
                lines.append(f"    {line}")

    lines.append("")
    lines.append("-" * 80)
    lines.append(f"RELATED EVENTS ({len(events)} total)")
    lines.append("-" * 80)

    for event in events[:50]:  # Limit to 50 events
        lines.append(f"\n[{event.timestamp.strftime('%Y-%m-%d %H:%M:%S')}] {event.log_type.value.upper()}")
        lines.append(f"  Event ID: {event.event_id}")
        lines.append(f"  Source IP: {event.source_ip or 'N/A'}")
        lines.append(f"  Dest IP: {event.destination_ip or 'N/A'}")
        lines.append(f"  Username: {event.username or 'N/A'}")
        lines.append(f"  Severity: {event.severity.value}")
        lines.append(f"  Message: {event.message}")

    if len(events) > 50:
        lines.append(f"\n... and {len(events) - 50} more events")

    lines.append("")
    lines.append("=" * 80)
    lines.append(f"Report generated: {datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S UTC')}")
    lines.append("=" * 80)

    return "\n".join(lines)


def _generate_html_report(incident: Incident, alerts: List[Alert], events: List[EventLog], explanations: dict) -> str:
    """Generate HTML format report"""
    severity_colors = {
        "critical": "#dc2626",
        "high": "#ea580c",
        "medium": "#d97706",
        "low": "#65a30d",
        "info": "#3b82f6"
    }

    def severity_badge(sev):
        color = severity_colors.get(sev, "#6b7280")
        return f'<span style="background:{color};color:white;padding:2px 8px;border-radius:4px;font-size:12px;font-weight:bold;">{sev.upper()}</span>'

    html = f"""<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Incident Report - {incident.title}</title>
    <style>
        body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; max-width: 1000px; margin: 0 auto; padding: 20px; color: #1f2937; }}
        .header {{ border-bottom: 3px solid #dc2626; padding-bottom: 20px; margin-bottom: 30px; }}
        .title {{ font-size: 28px; font-weight: 700; color: #111827; margin: 0; }}
        .meta {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px; margin-top: 20px; }}
        .meta-item {{ background: #f9fafb; padding: 15px; border-radius: 8px; border-left: 4px solid #dc2626; }}
        .meta-label {{ font-size: 12px; text-transform: uppercase; color: #6b7280; font-weight: 600; }}
        .meta-value {{ font-size: 16px; font-weight: 500; color: #111827; }}
        .section {{ margin-top: 40px; }}
        .section-title {{ font-size: 20px; font-weight: 600; color: #111827; border-bottom: 2px solid #e5e7eb; padding-bottom: 10px; }}
        .alert-card {{ background: #fff; border: 1px solid #e5e7eb; border-radius: 8px; padding: 20px; margin-bottom: 20px; }}
        .alert-header {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; }}
        .alert-title {{ font-size: 18px; font-weight: 600; color: #111827; }}
        .alert-meta {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-top: 15px; }}
        .alert-meta-item {{ background: #f9fafb; padding: 10px; border-radius: 6px; }}
        .explanation {{ background: #fef3c7; border-left: 4px solid #f59e0b; padding: 15px; margin-top: 15px; border-radius: 0 8px 8px 0; white-space: pre-wrap; font-family: monospace; font-size: 13px; }}
        .event-list {{ display: grid; gap: 10px; }}
        .event-item {{ background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 6px; padding: 15px; }}
        .event-header {{ display: flex; gap: 15px; flex-wrap: wrap; margin-bottom: 10px; }}
        .event-tag {{ background: #e5e7eb; padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: 500; }}
        .footer {{ margin-top: 50px; padding-top: 20px; border-top: 1px solid #e5e7eb; text-align: center; color: #6b7280; font-size: 14px; }}
    </style>
</head>
<body>
    <div class="header">
        <h1 class="title">Incident Report: {incident.title}</h1>
        <div class="meta">
            <div class="meta-item">
                <div class="meta-label">Incident ID</div>
                <div class="meta-value">#{incident.id}</div>
            </div>
            <div class="meta-item">
                <div class="meta-label">Severity</div>
                <div class="meta-value">{severity_badge(incident.severity.value)}</div>
            </div>
            <div class="meta-item">
                <div class="meta-label">Status</div>
                <div class="meta-value">{incident.status.value.upper()}</div>
            </div>
            <div class="meta-item">
                <div class="meta-label">Created</div>
                <div class="meta-value">{incident.created_at.strftime('%Y-%m-%d %H:%M:%S UTC')}</div>
            </div>
            <div class="meta-item">
                <div class="meta-label">Updated</div>
                <div class="meta-value">{incident.updated_at.strftime('%Y-%m-%d %H:%M:%S UTC')}</div>
            </div>
            {f'<div class="meta-item"><div class="meta-label">Resolved</div><div class="meta-value">{incident.resolved_at.strftime("%Y-%m-%d %H:%M:%S UTC")}</div></div>' if incident.resolved_at else ''}
            {f'<div class="meta-item"><div class="meta-label">Assigned To</div><div class="meta-value">{incident.assigned_to}</div></div>' if incident.assigned_to else ''}
        </div>
    </div>

    <div class="section">
        <h2 class="section-title">Description</h2>
        <p>{incident.description}</p>
    </div>

    {f'<div class="section"><h2 class="section-title">AI Summary</h2><div style="white-space: pre-wrap; background: #f0f9ff; border-left: 4px solid #3b82f6; padding: 15px; border-radius: 0 8px 8px 0;">{incident.ai_summary}</div></div>' if incident.ai_summary else ''}

    <div class="section">
        <h2 class="section-title">Alerts ({len(alerts)} total)</h2>
"""

    for alert in alerts:
        html += f"""
        <div class="alert-card">
            <div class="alert-header">
                <h3 class="alert-title">#{alert.id}: {alert.title}</h3>
                {severity_badge(alert.severity.value)}
            </div>
            <div class="alert-meta">
                <div class="alert-meta-item"><div class="meta-label">Rule</div><div class="meta-value">{alert.rule_name}</div></div>
                <div class="alert-meta-item"><div class="meta-label">Source IP</div><div class="meta-value">{alert.source_ip or 'N/A'}</div></div>
                <div class="alert-meta-item"><div class="meta-label">Username</div><div class="meta-value">{alert.username or 'N/A'}</div></div>
                <div class="alert-meta-item"><div class="meta-label">Event Count</div><div class="meta-value">{alert.event_count}</div></div>
                <div class="alert-meta-item"><div class="meta-label">First Seen</div><div class="meta-value">{alert.first_seen.strftime('%Y-%m-%d %H:%M:%S')}</div></div>
                <div class="alert-meta-item"><div class="meta-label">Last Seen</div><div class="meta-value">{alert.last_seen.strftime('%Y-%m-%d %H:%M:%S')}</div></div>
                <div class="alert-meta-item"><div class="meta-label">Status</div><div class="meta-value">{alert.status.value.upper()}</div></div>
            </div>
            <p><strong>Description:</strong> {alert.description}</p>
            {f'<div class="explanation"><strong>AI Explanation:</strong>\n{explanations[alert.id]}</div>' if alert.id in explanations else ''}
        </div>
"""

    html += f"""
    </div>

    <div class="section">
        <h2 class="section-title">Related Events ({len(events)} total)</h2>
        <div class="event-list">
"""

    for event in events[:100]:  # Limit to 100 events
        html += f"""
        <div class="event-item">
            <div class="event-header">
                <span class="event-tag" style="background: {severity_colors.get(event.severity.value, '#6b7280')}; color: white;">{event.severity.value.upper()}</span>
                <span class="event-tag">{event.log_type.value.upper()}</span>
                <span class="event-tag">Event ID: {event.event_id}</span>
            </div>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; font-size: 13px;">
                <div><strong>Time:</strong> {event.timestamp.strftime('%Y-%m-%d %H:%M:%S')}</div>
                <div><strong>Source IP:</strong> {event.source_ip or 'N/A'}</div>
                <div><strong>Dest IP:</strong> {event.destination_ip or 'N/A'}</div>
                <div><strong>User:</strong> {event.username or 'N/A'}</div>
            </div>
            <p style="margin-top: 10px; font-family: monospace; font-size: 13px;">{event.message}</p>
        </div>
"""

    if len(events) > 100:
        html += f'<p style="color: #6b7280; text-align: center; margin-top: 20px;">... and {len(events) - 100} more events</p>'

    html += f"""
        </div>
    </div>

    <div class="footer">
        Report generated on {datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S UTC')} by AI-Powered SOC Monitoring Dashboard
    </div>
</body>
</html>
"""
    return html


@router.get("/incident/{incident_id}/download")
@limiter.limit("60/minute")
def download_incident_report(
    request: Request,
    incident_id: int,
    format: str = Query("html", pattern="^(html|json|txt)$"),
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Download incident report as file"""
    return generate_incident_report(incident_id, format, db)


@router.get("/executive-summary")
@limiter.limit("60/minute")
def generate_executive_summary(
    request: Request,
    hours: int = Query(168, ge=1, le=720),  # Default 7 days
    db: Session = Depends(get_db),
    current_user = Depends(require_viewer)
):
    """Generate executive summary report"""
    since = datetime.utcnow() - timedelta(hours=hours)

    # Overall stats
    total_events = db.query(func.count(EventLog.id)).filter(EventLog.timestamp >= since).scalar()
    total_alerts = db.query(func.count(Alert.id)).filter(Alert.timestamp >= since).scalar()
    total_incidents = db.query(func.count(Incident.id)).filter(Incident.timestamp >= since).scalar()

    # Severity breakdown
    alert_severity = db.query(Alert.severity, func.count(Alert.id)).filter(Alert.timestamp >= since).group_by(Alert.severity).all()
    severity_counts = {s.value: c for s, c in alert_severity}

    # Top rules
    top_rules = db.query(Alert.rule_name, func.count(Alert.id)).filter(Alert.timestamp >= since).group_by(Alert.rule_name).order_by(desc(func.count(Alert.id))).limit(5).all()

    # Top source IPs
    top_ips = db.query(EventLog.source_ip, func.count(EventLog.id)).filter(
        and_(EventLog.timestamp >= since, EventLog.source_ip.isnot(None))
    ).group_by(EventLog.source_ip).order_by(desc(func.count(EventLog.id))).limit(5).all()

    # Open incidents
    open_incidents = db.query(Incident).filter(
        and_(Incident.timestamp >= since, Incident.status.in_([AlertStatus.OPEN, AlertStatus.INVESTIGATING]))
    ).count()

    # Critical/High alerts
    critical_high = severity_counts.get("critical", 0) + severity_counts.get("high", 0)

    return {
        "report_type": "executive_summary",
        "time_range": f"Last {hours} hours",
        "generated_at": datetime.utcnow().isoformat(),
        "overview": {
            "total_events": total_events,
            "total_alerts": total_alerts,
            "total_incidents": total_incidents,
            "open_incidents": open_incidents,
            "critical_high_alerts": critical_high
        },
        "alert_severity_breakdown": severity_counts,
        "top_detection_rules": [{"rule": r[0], "count": r[1]} for r in top_rules],
        "top_source_ips": [{"ip": r[0], "count": r[1]} for r in top_ips],
        "key_findings": _generate_key_findings(severity_counts, top_rules, top_ips, critical_high),
        "recommendations": _generate_recommendations(severity_counts, critical_high, open_incidents)
    }


def _generate_key_findings(severity_counts, top_rules, top_ips, critical_high):
    findings = []

    if critical_high > 0:
        findings.append(f"{critical_high} critical/high severity alerts require immediate attention")

    if top_rules:
        findings.append(f"Most active detection rule: '{top_rules[0][0]}' with {top_rules[0][1]} triggers")

    if top_ips:
        findings.append(f"Top source IP: {top_ips[0][0]} with {top_ips[0][1]} events")

    total_alerts = sum(severity_counts.values())
    if total_alerts == 0:
        findings.append("No alerts generated in the reporting period")

    return findings


def _generate_recommendations(severity_counts, critical_high, open_incidents):
    recommendations = []

    if critical_high > 0:
        recommendations.append("Prioritize investigation of critical and high severity alerts")
        recommendations.append("Consider activating incident response procedures for confirmed threats")

    if open_incidents > 5:
        recommendations.append(f"Review and triage {open_incidents} open incidents")

    if severity_counts.get("medium", 0) > 20:
        recommendations.append("High volume of medium alerts - review detection rule thresholds")

    recommendations.append("Ensure all detection rules are properly tuned for your environment")
    recommendations.append("Regularly update threat intelligence feeds for IP reputation")
    recommendations.append("Conduct periodic tabletop exercises for incident response")

    return recommendations


# Need to import func
from sqlalchemy import func