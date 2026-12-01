from decimal import Decimal
from fastapi.testclient import TestClient
from app import app

client = TestClient(app)

def test_calculates_exact_decimal_total():
    response = client.post("/api/v1/pricing/calculate", json={
        "currency": "inr", "occupancy": 3,
        "nights": [{"date": "2027-01-10", "base": "5400", "seasonal_multiplier": "1.2"}],
        "discount_percent": "10", "tax_percent": "18"
    })
    assert response.status_code == 200
    assert response.json()["total"] == 7569.94

def test_rejects_invalid_currency():
    response = client.post("/api/v1/pricing/calculate", json={
        "currency": "RUPEES", "nights": [{"date": "2027-01-10", "base": "5400"}]
    })
    assert response.status_code == 422

def test_rank_filters_and_orders_properties():
    response = client.post("/api/v1/search/rank", json={
        "destination": "Goa", "min_rating": "4.5",
        "properties": [
            {"id": "p1", "destination": "Goa", "rating": "4.8", "price_from": "5400", "available": True},
            {"id": "p2", "destination": "Manali", "rating": "4.9", "price_from": "4200", "available": True}
        ]
    })
    assert response.status_code == 200
    assert [p["id"] for p in response.json()["data"]] == ["p1"]
