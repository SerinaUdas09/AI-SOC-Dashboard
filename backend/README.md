# AI-Powered SOC Monitoring Dashboard

A comprehensive Security Operations Center monitoring dashboard with AI-powered alert explanations, designed for cybersecurity portfolio and Upwork freelancing.

## Architecture Overview

### Frontend
- **React 18** + **Vite** + **React Router DOM v7**
- **Tailwind CSS v4** with custom color palette
- **Recharts** for data visualizations
- **Lucide React** icons
- **clsx** for className composition
- Real-time Live Feed with 5-second polling

### Backend
- **FastAPI** (Python) with SQLAlchemy 2.0 ORM
- **SQLite** database (StaticPool for testing)
- **Pydantic v2** schemas
- **Uvicorn** server on port 8002
- **JWT Authentication** with bcrypt password hashing
- **Role-Based Access Control** (ADMIN, ANALYST, VIEWER)
- **Rate Limiting** via slowapi
- **Security Headers** (CSP, HSTS, X-Content-Type-Options, etc.)

### Detection Engine
- **10 Rule Types**: brute_force, suspicious_ip, unusual_time, port_scan, c2_beacon, lateral_movement, privilege_escalation, data_exfiltration, suspicious_process, credential_access
- **MITRE ATT&CK** technique mapping
- **DetectionEngine** with configurable thresholds

### AI Explanation Engine
- **4-Tier Fallback Chain**:
  1. Ollama (local LLMs)
  2. llama.cpp (local inference)
  3. Transformers/TinyLlama
  4. Rules-based explanations
- `get_ai_engine()` utility for selecting appropriate tier

### Synthetic Data Generator
- **4 Attack Scenarios**: brute_force, port_scan, c2_beacon, lateral_movement
- Generates realistic Windows event logs
- 2,188 events, 19 alerts from 4 scenarios verified

## API Endpoints (38+ endpoints)

### Authentication (`/auth`)
- `POST /login` - Login with username/password
- `POST /refresh` - Refresh JWT access token
- `POST /register` - Register new user (admin only)
- `GET /me` - Get current user profile
- `POST /change-password` - Change password
- `GET /users` - List all users (admin only)
- `GET /users/{user_id}` - Get user by ID (admin only)
- `PUT /users/{user_id}` - Update user (admin only)
- `DELETE /users/{user_id}` - Delete user (admin only)

### Events (`/events`)
- `GET /` - Get filtered events with pagination
- `GET /stats/summary` - Event statistics
- `GET /live-feed` - Live event feed
- `POST /generate` - Generate synthetic events
- `DELETE /clear` - Clear all events

### Alerts (`/alerts`)
- `GET /` - Get filtered alerts with pagination
- `GET /stats/summary` - Alert statistics
- `GET /{alert_id}` - Get specific alert
- `GET /{alert_id}/events` - Get events related to alert
- `GET /{alert_id}/explain` - Get AI explanation
- `PATCH /{alert_id}` - Update alert
- `POST /analyze` - Run detection engine
- `DELETE /clear` - Clear all alerts

### Incidents (`/incidents`)
- `GET /` - Get filtered incidents with pagination
- `GET /stats/summary` - Incident statistics
- `GET /{incident_id}` - Get specific incident
- `GET /{incident_id}/timeline` - Get incident timeline
- `GET /{incident_id}/explain` - Get AI summary
- `POST /` - Create incident from alerts (analyst+)
- `PATCH /{incident_id}` - Update incident
- `POST /auto-create` - Auto-group alerts into incidents (analyst+)
- `DELETE /clear` - Clear all incidents (admin only)

### Dashboard (`/dashboard`)
- `GET /stats` - Comprehensive dashboard statistics
- `GET /charts/events-by-hour` - Hourly event counts
- `GET /charts/events-by-type` - Event type distribution
- `GET /charts/alerts-by-severity` - Severity breakdown
- `GET /charts/top-source-ips` - Top source IPs
- `GET /charts/top-alert-rules` - Top detection rules
- `GET /charts/alert-timeline` - Alert timeline by hour/severity
- `GET /recent-alerts` - Most recent alerts
- `GET /open-incidents` - Open incidents
- `POST /refresh-stats` - Refresh statistics
- `POST /initialize` - Initialize dashboard with sample data

### Reports (`/reports`)
- `GET /incident/{incident_id}` - Generate incident report (HTML/JSON/TXT)
- `GET /incident/{incident_id}/download` - Download report as file
- `GET /executive-summary` - Executive summary report

### Rules (`/rules`)
- `GET /` - Get all detection rules
- `GET /{rule_id}` - Get specific rule
- `POST /` - Create new rule (analyst+)
- `PATCH /{rule_id}` - Update rule (analyst+)
- `DELETE /{rule_id}` - Delete rule (admin only)
- `POST /{rule_id}/toggle` - Enable/disable rule (analyst+)
- `GET /types/list` - Get available rule types

## Security Features

### Authentication & Authorization
- **JWT Access Tokens** (short-lived) + **Refresh Tokens** (long-lived)
- **Password Hashing** with bcrypt (rounds=12)
- **Role-Based Access Control**:
  - **ADMIN**: Full access (users, incidents clear, rule management)
  - **ANALYST**: Create incidents, toggle rules, analyze events
  - **VIEWER**: Read-only access to events, alerts, dashboards
- **Authentication Dependencies**: `require_viewer`, `require_analyst`, `require_admin`

### Rate Limiting
- Global default: 100/minute via slowapi
- Endpoint-specific limits:
  - Read endpoints: 60/minute
  - Generate/analyze: 10/minute
  - Create endpoints: 20/minute
  - Admin-only: 5-10/minute

### CORS Configuration
- Restricted to `ALLOWED_ORIGINS` environment variable
- Production mode: only configured origins allowed
- Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS
- Headers: Authorization, Content-Type, Accept, X-Requested-With

### Security Headers (Production)
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `X-XSS-Protection: 1; mode=block`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: geolocation=(), microphone=(), camera=()`
- `Strict-Transport-Security: max-age=31536000; includeSubDomains` (production only)

### Production Hardening
- `/docs`, `/redoc`, `/openapi.json` disabled in production
- Debug endpoints protected
- Credentials never exposed in logs

## Quick Start

### Prerequisites
- Python 3.11+
- Node.js 18+ (for frontend)
- pip, npm

### Backend Setup
```bash
cd backend
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env  # Edit with your settings
uvicorn app.main:app --host 0.0.0.0 --port 8002
```

### Frontend Setup
```bash
cd frontend
npm install
npm run dev
```

The frontend will proxy API calls to `http://localhost:8002/api`.

### Default Accounts
After initialization:
- **Admin**: admin / admin123
- **Analyst**: analyst / analyst123
- **Viewer**: viewer / viewer123

## Production Deployment

1. Set `ENVIRONMENT=production` in `.env`
2. Configure `ALLOWED_ORIGINS` with your frontend domain(s)
3. Generate a strong `SECRET_KEY`
4. Set up HTTPS (HSTS enabled in production)
5. Configure production database (PostgreSQL recommended)
6. Set up process manager (systemd, PM2) and reverse proxy (Nginx, Caddy)
7. Enable firewall and restrict port 8002 to internal network

## Repository Structure

```
AI_SOC_Dashboard/
├── backend/
│   ├── app/
│   │   ├── api/           # API routers (events, alerts, incidents, etc.)
│   │   ├── core/          # Security, configuration
│   │   ├── models.py      # SQLAlchemy models
│   │   ├── schemas.py     # Pydantic v2 schemas
│   │   ├── detection.py   # Detection engine
│   │   ├── ai_explanation.py  # AI explanation engine
│   │   └── main.py        # FastAPI app entry point
│   ├── requirements.txt   # Python dependencies
│   ├── .env.example      # Environment variables template
│   └── .gitignore        # Git ignore rules
├── frontend/
│   ├── src/
│   ├── index.html
│   └── vite.config.ts
├── AUDIT_REPORT.md       # Comprehensive audit report
└── README.md             # This file
```

## Testing

### Backend Tests
```bash
cd backend
pytest -xvs
# Expected: 3/3 tests pass
```

### Playwright Verification
```bash
cd AI_SOC_Dashboard
# Run Playwright to verify all 6 pages pass
# All interactive elements tested: buttons, filters, forms, pagination
```

## License

MIT License - see LICENSE file for details.

## Security

This project handles security-sensitive data. Please:
- Never commit `.env` files with real credentials
- Rotate secrets regularly in production
- Monitor rate limiting logs for abuse
- Keep dependencies updated