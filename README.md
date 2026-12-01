# AI SOC Dashboard

A full-stack Security Operations Center (SOC) monitoring dashboard with real-time threat detection, alert management, incident tracking, and AI-powered security analytics.

## Features

- **Real-time Threat Monitoring**: Synthetic security event simulation with 6 attack scenarios (replay of Windows event logs: 4624, 4625, 5152, 5156, 4688, 4663)
- **RBAC Access Control**: Three user roles — Viewer, Analyst, Admin — with endpoint-level permissions
- **JWT Authentication**: Access and refresh token flow with bcrypt password hashing
- **Rate Limiting**: slowapi middleware applied across all API endpoints
- **Security Headers**: Production-ready headers (CSP, X-Frame-Options, X-Content-Type-Options, HSTS)
- **Recharts Visualizations**: 6 interactive dashboard charts showing alerts, events, incidents, and detection metrics
- **Simulation Mode**: Toggle synthetic security data generation on/off
- **Live Feed Panel**: Real-time event streaming with auto-refresh
- **Multi-Format Reports**: Export detection data in JSON, CSV, and PDF formats

## Screenshots

| Page | Screenshot |
| :--- | :--- |
| Dashboard | ![Dashboard](docs/screenshots/dashboard-screenshot.png) |
| Events | ![Events](docs/screenshots/events-screenshot.png) |
| Alerts | ![Alerts](docs/screenshots/alerts-screenshot.png) |
| Incidents | ![Incidents](docs/screenshots/incidents-screenshot.png) |
| Reports | ![Reports](docs/screenshots/reports-screenshot.png) |
| Settings | ![Settings](docs/screenshots/settings-screenshot.png) |

## Architecture

```
frontend/          → React 18 + Vite + Tailwind CSS + Recharts
backend/           → FastAPI + SQLAlchemy 2.0 ORM + JWT auth + Rate limiting
soc_dashboard.db   → SQLite database for user data and security events
```

## Development

```bash
# Start backend (port 8002)
cd backend && uvicorn app.main:app --reload --port 8002

# Start frontend (port 5173)
cd frontend && npm run dev
```

## Demo Credentials

| Username | Password | Role |
| :--- | :--- | :--- |
| admin | admin123 | admin |
| analyst | analyst123 | analyst |
| viewer | viewer123 | viewer |

> ⚠️ These are demo credentials for local development only. Do not use in production.

## Security

- `.env` and `.venv` are strictly ignored via `.gitignore`
- `SECRET_KEY` is loaded from environment variables — never hardcoded
- Passwords are bcrypt-hashed (rounds=12)
- All API endpoints are protected via JWT middleware
- Rate limiting enforced at 100 requests/minute per client

## License

MIT License