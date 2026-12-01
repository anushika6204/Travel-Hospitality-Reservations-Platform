from decimal import Decimal, ROUND_HALF_UP
from fastapi import FastAPI
from pydantic import BaseModel, Field, field_validator

app = FastAPI(title="TripSphere Pricing & Search", version="1.0")
CENT = Decimal("0.01")

class Night(BaseModel):
    date: str
    base: Decimal = Field(gt=0)
    seasonal_multiplier: Decimal = Field(default=Decimal("1"), ge=Decimal("0.5"), le=Decimal("3"))

class PriceRequest(BaseModel):
    currency: str = "INR"
    nights: list[Night] = Field(min_length=1)
    occupancy: int = Field(ge=1, le=8)
    discount_percent: Decimal = Field(default=0, ge=0, le=50)
    tax_percent: Decimal = Field(default=18, ge=0, le=50)

    @field_validator("currency")
    @classmethod
    def valid_currency(cls, value: str) -> str:
        if len(value) != 3:
            raise ValueError("currency must be a three-letter code")
        return value.upper()

def money(value: Decimal) -> Decimal:
    return value.quantize(CENT, rounding=ROUND_HALF_UP)

@app.get("/health")
def health():
    return {"status": "ok", "service": "pricing-search"}

@app.post("/api/v1/pricing/calculate")
def calculate_price(request: PriceRequest):
    room_subtotal = sum((money(n.base * n.seasonal_multiplier) for n in request.nights), Decimal("0"))
    occupancy_factor = Decimal("1") + Decimal(max(request.occupancy - 2, 0)) * Decimal("0.10")
    adjusted = money(room_subtotal * occupancy_factor)
    discount = money(adjusted * request.discount_percent / Decimal("100"))
    taxable = adjusted - discount
    tax = money(taxable * request.tax_percent / Decimal("100"))
    return {
        "currency": request.currency,
        "subtotal": money(adjusted),
        "discount": discount,
        "tax": tax,
        "total": money(taxable + tax)
    }

class Property(BaseModel):
    id: str
    destination: str
    rating: Decimal = Field(ge=0, le=5)
    price_from: Decimal = Field(gt=0)
    available: bool = True

class SearchRequest(BaseModel):
    destination: str = Field(min_length=1)
    min_rating: Decimal = Field(default=0, ge=0, le=5)
    properties: list[Property] = Field(default_factory=list)

@app.post("/api/v1/search/rank")
def rank_search(request: SearchRequest):
    matches = [p for p in request.properties if p.available and p.destination.lower() == request.destination.lower() and p.rating >= request.min_rating]
    matches.sort(key=lambda p: (-(p.rating * Decimal("0.7") + (Decimal("5000") - p.price_from) / Decimal("1000")), p.id))
    return {"data": matches, "ranking": "rating 70%, normalized affordable value 30%"}
