import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { bookings, holds, createApp } from "./app.js";

const secret = "local-development-secret";
function token(role: "traveler" | "property_manager" | "support" | "admin" = "traveler") {
  return jwt.sign({ id: role === "traveler" ? "traveler-1" : `${role}-1`, role }, secret, { expiresIn: "1h" });
}

describe("TripSphere booking API", () => {
  beforeEach(() => { bookings.clear(); holds.clear(); process.env.JWT_SECRET = secret; });

  it("searches properties", async () => {
    const res = await request(createApp()).get("/api/v1/properties?destination=goa");
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
  });

  it("creates a hold and confirms a reservation", async () => {
    const app = createApp();
    const hold = await request(app).post("/api/v1/holds").set("Authorization", `Bearer ${token()}`).send({
      propertyId: "p1", roomTypeId: "deluxe", checkIn: "2027-01-10", checkOut: "2027-01-12"
    });
    expect(hold.status).toBe(201);
    const reservation = await request(app).post("/api/v1/reservations").set("Authorization", `Bearer ${token()}`).send({
      holdId: hold.body.data.id, propertyId: "p1", roomTypeId: "deluxe",
      checkIn: "2027-01-10", checkOut: "2027-01-12", amount: 10800,
      guests: [{ name: "Asha Shah", email: "asha@example.test" }]
    });
    expect(reservation.status).toBe(201);
    expect(reservation.body.data.status).toBe("confirmed");
  });

  it("rejects invalid dates", async () => {
    const res = await request(createApp()).post("/api/v1/holds").set("Authorization", `Bearer ${token()}`).send({
      propertyId: "p1", roomTypeId: "deluxe", checkIn: "2027-01-12", checkOut: "2027-01-10"
    });
    expect(res.status).toBe(400);
  });

  it("rejects a traveler trying to inspect another traveler reservation", async () => {
    const app = createApp();
    const created = await request(app).post("/api/v1/reservations").set("Authorization", `Bearer ${token()}`).send({
      propertyId: "p1", roomTypeId: "deluxe", checkIn: "2027-03-10", checkOut: "2027-03-12",
      amount: 5400, guests: [{ name: "Asha Shah", email: "asha@example.test" }]
    });
    const otherTraveler = jwt.sign({ id: "traveler-2", role: "traveler" }, secret, { expiresIn: "1h" });
    const denied = await request(app).get(`/api/v1/reservations/${created.body.data.id}`).set("Authorization", `Bearer ${otherTraveler}`);
    expect(denied.status).toBe(403);
  });

  it("allows support to inspect a reservation", async () => {
    const app = createApp();
    const created = await request(app).post("/api/v1/reservations").set("Authorization", `Bearer ${token()}`).send({
      propertyId: "p1", roomTypeId: "suite", checkIn: "2027-04-10", checkOut: "2027-04-12",
      amount: 8000, guests: [{ name: "Test Traveler", email: "traveler@example.test" }]
    });
    const inspected = await request(app).get(`/api/v1/reservations/${created.body.data.id}`).set("Authorization", `Bearer ${token("support")}`);
    expect(inspected.status).toBe(200);
  });
});
