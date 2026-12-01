import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.database import get_db, SessionLocal, engine
from app.models import User, UserRole, Base
from app.core.security import get_password_hash

# Create tables for testing
Base.metadata.create_all(bind=engine)

client = TestClient(app)

@pytest.fixture(scope="module")
def auth_headers():
    # Create a test user directly in the database
    db = SessionLocal()
    test_user = db.query(User).filter(User.username == "testuser").first()
    if not test_user:
        test_user = User(
            username="testuser",
            email="test@example.com",
            hashed_password=get_password_hash("testpassword"),
            role=UserRole.ADMIN,
            is_active=True
        )
        db.add(test_user)
        db.commit()
        db.refresh(test_user)
    db.close()

    # Log in to get token
    response = client.post("/api/auth/login", data={
        "username": "testuser",
        "password": "testpassword"
    })
    assert response.status_code == 200
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}

def test_get_events(auth_headers):
    response = client.get("/api/events/", headers=auth_headers)
    assert response.status_code == 200
    data = response.json()
    # API returns paginated format: {items: [], total: N, page: N, page_size: N}
    assert "items" in data
    assert "total" in data
    assert "page" in data
    assert "page_size" in data
    assert isinstance(data["items"], list)

def test_get_live_feed(auth_headers):
    response = client.get("/api/events/live-feed", headers=auth_headers)
    assert response.status_code == 200
    # live-feed returns a list directly (not paginated)
    assert isinstance(response.json(), list)

def test_health_check():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
