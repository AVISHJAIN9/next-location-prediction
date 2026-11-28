import csv
import io
import pytest
from fastapi.testclient import TestClient

try:
    from backend.app.main import app
except ImportError:
    from app.main import app

client = TestClient(app)


def test_auth_registration_login_me_lifecycle():
    """Verify registration, login, and profile fetching."""
    test_email = "test_step3_lifecycle@demo.local"
    test_password = "Password123!"

    # 1. Register new user
    reg_res = client.post("/auth/register", json={
        "name": "Step3 Test User",
        "email": test_email,
        "password": test_password,
    })
    assert reg_res.status_code == 201, reg_res.text
    reg_data = reg_res.json()
    assert "access_token" in reg_data
    assert reg_data["user"]["email"] == test_email
    assert reg_data["user"]["consent"]["location_tracking_allowed"] is False
    token = reg_data["access_token"]

    # 2. Duplicate registration returns 409
    dup_res = client.post("/auth/register", json={
        "name": "Step3 Test User Duplicate",
        "email": test_email,
        "password": test_password,
    })
    assert dup_res.status_code == 409

    # 3. Login returns token
    login_res = client.post("/auth/login", json={
        "email": test_email,
        "password": test_password,
    })
    assert login_res.status_code == 200
    login_data = login_res.json()
    assert "access_token" in login_data

    # 4. GET /auth/me returns profile
    me_res = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_res.status_code == 200
    me_data = me_res.json()
    assert me_data["email"] == test_email
    assert me_data["consent"]["location_tracking_allowed"] is False

    # Cleanup test user
    del_res = client.delete("/privacy/my-data?delete_account=true", headers={"Authorization": f"Bearer {token}"})
    assert del_res.status_code == 200


def test_consent_gate_and_checkin_flow():
    """Verify checkin requires consent (403), then succeeds after PUT consent."""
    test_email = "test_consent_gate@demo.local"
    reg_res = client.post("/auth/register", json={
        "name": "Consent Gate User",
        "email": test_email,
        "password": "Password123!",
    })
    assert reg_res.status_code == 201
    token = reg_res.json()["access_token"]
    user_id = reg_res.json()["user"]["id"]

    # 1. POST /checkin without consent -> HTTP 403 Forbidden
    chk_blocked = client.post("/checkin", headers={"Authorization": f"Bearer {token}"}, json={
        "place_id": "plc_metro_indiranagar",
        "temperature": 25.5,
        "is_raining": False,
    })
    assert chk_blocked.status_code == 403
    assert "Location tracking consent required" in chk_blocked.json()["detail"]

    # 2. Grant consent via PUT /privacy/consent
    consent_res = client.put("/privacy/consent", headers={"Authorization": f"Bearer {token}"}, json={
        "location_tracking_allowed": True,
        "analytics_allowed": True,
        "consent_version": "1.0",
    })
    assert consent_res.status_code == 200
    assert consent_res.json()["location_tracking_allowed"] is True

    # 3. Check-in now succeeds -> HTTP 201 Created
    chk_allowed = client.post("/checkin", headers={"Authorization": f"Bearer {token}"}, json={
        "place_id": "plc_metro_indiranagar",
        "temperature": 25.5,
        "is_raining": False,
    })
    assert chk_allowed.status_code == 201
    chk_data = chk_allowed.json()
    assert chk_data["status"] == "ok"
    assert chk_data["checkin"]["place_id"] == "plc_metro_indiranagar"
    assert "h3_cell" in chk_data["checkin"]

    # Cleanup test user
    client.delete("/privacy/my-data?delete_account=true", headers={"Authorization": f"Bearer {token}"})


def test_history_filtering_and_csv_export():
    """Verify user history filtering (category, weekday) and CSV stream download."""
    # Seeded user 1 (Aarav, user_id=1)
    res = client.get("/history/1?limit=20&order=desc")
    assert res.status_code == 200
    data = res.json()
    assert data["user_id"] == 1
    assert data["total"] > 0
    assert len(data["checkins"]) <= 20
    assert len(data["categories"]) > 0

    # Test category filter
    cat_res = client.get("/history/1?category=Metro")
    assert cat_res.status_code == 200
    cat_data = cat_res.json()
    assert all("Metro" in item["category"] for item in cat_data["checkins"])

    # Test weekday filter (e.g. 0=Monday)
    dow_res = client.get("/history/1?weekday=0")
    assert dow_res.status_code == 200
    dow_data = dow_res.json()
    assert dow_data["total"] > 0

    # Test CSV Export
    csv_res = client.get("/history/1/export?anonymize=true")
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers["content-type"]
    assert "attachment; filename=" in csv_res.headers["content-disposition"]
    reader = csv.reader(io.StringIO(csv_res.text))
    rows = list(reader)
    header = rows[0]
    assert "anonymized_user_id" in header or "user_id" in header
    assert len(rows) > 10


def test_place_search_and_nearby():
    """Verify place text search, H3 nearby spatial queries, and category listing."""
    # 1. Text search
    search_res = client.get("/places/search?q=cafe")
    assert search_res.status_code == 200
    search_data = search_res.json()
    assert search_data["total"] > 0
    assert any("Cafe" in p["category"] or "cafe" in p["name"].lower() for p in search_data["places"])

    # 2. Nearby query around MG Road / Indiranagar
    nearby_res = client.get("/places/nearby?lat=12.9716&lon=77.5946&k_ring=1")
    assert nearby_res.status_code == 200
    nearby_data = nearby_res.json()
    assert nearby_data["total"] > 0
    assert "h3_cell" in nearby_data
    assert "distance_km" in nearby_data["places"][0]
    # Verify sorted ascending by distance
    distances = [p["distance_km"] for p in nearby_data["places"]]
    assert distances == sorted(distances)

    # 3. Categories listing
    cats_res = client.get("/places/categories")
    assert cats_res.status_code == 200
    cats = cats_res.json()
    assert len(cats) >= 5
    assert any(c["category"] == "Metro Station" for c in cats)


def test_demo_users_and_demo_switch():
    """Verify demo user listing and 1-click JWT demo switching."""
    demo_res = client.get("/auth/demo-users")
    assert demo_res.status_code == 200
    demos = demo_res.json()
    assert len(demos) == 5
    coldstart_user = next(u for u in demos if "coldstart" in u["email"])
    assert coldstart_user["checkin_count"] == 0

    # Test demo switch
    switch_res = client.post(f"/auth/demo-switch/{demos[0]['id']}")
    assert switch_res.status_code == 200
    switch_data = switch_res.json()
    assert "access_token" in switch_data
    assert switch_data["user"]["email"] == demos[0]["email"]
