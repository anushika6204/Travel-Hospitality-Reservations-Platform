import express from "express";
import cors from "cors";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { randomUUID } from "node:crypto";
import { ZodError, z } from "zod";
import jwt from "jsonwebtoken";

export type Role = "traveler" | "property_manager" | "support" | "admin";
export type User = { id: string; role: Role };

export const properties = [
  { id: "p1", name: "Azure Bay Resort", destination: "Goa", country: "India", rating: 4.8, priceFrom: 5400, lat: 15.2993, lng: 74.1240 },
  { id: "p2", name: "Mountain Pine Lodge", destination: "Manali", country: "India", rating: 4.6, priceFrom: 4200, lat: 32.2396, lng: 77.1887 },
  { id: "p3", name: "Royal Palm Hotel", destination: "Jaipur", country: "India", rating: 4.7, priceFrom: 3800, lat: 26.9124, lng: 75.7873 }
];

type Hold = { id: string; propertyId: string; roomTypeId: string; checkIn: string; checkOut: string; expiresAt: number; status: "active" | "expired" };
type Booking = { id: string; travelerId: string; propertyId: string; roomTypeId: string; checkIn: string; checkOut: string; status: "confirmed" | "cancelled"; amount: number };
export const holds = new Map<string, Hold>();
export const bookings = new Map<string, Booking>();

export function authenticate(req: express.Request, res: express.Response, next: express.NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Authentication required" } });
  try {
    const secret = process.env.JWT_SECRET || "local-development-secret";
    const payload = jwt.verify(header.slice(7), secret) as User;
    (req as express.Request & { user: User }).user = payload;
    next();
  } catch {
    res.status(401).json({ error: { code: "INVALID_TOKEN", message: "Invalid or expired token" } });
  }
}

export function authorize(...roles: Role[]) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const user = (req as express.Request & { user?: User }).user;
    if (!user || !roles.includes(user.role)) return res.status(403).json({ error: { code: "FORBIDDEN", message: "Insufficient permission" } });
    next();
  };
}

export function createApp() {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: "100kb" }));
  app.use(pinoHttp({ autoLogging: true }));
  app.use((req, _res, next) => {
    req.headers["x-request-id"] ||= randomUUID();
    next();
  });

  app.get("/health", (_req, res) => res.json({ status: "ok", service: "booking-api", time: new Date().toISOString() }));
  app.get("/api/v1/properties", (req, res) => {
    const destination = String(req.query.destination || "").trim().toLowerCase();
    const data = destination ? properties.filter(p => p.destination.toLowerCase().includes(destination)) : properties;
    res.json({ data, pagination: { page: 1, limit: 20, total: data.length } });
  });
  app.get("/api/v1/properties/:id", (req, res) => {
    const property = properties.find(p => p.id === req.params.id);
    if (!property) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Property not found" } });
    res.json({ data: { ...property, rooms: [
      { id: "deluxe", name: "Deluxe Room", capacity: 2, available: 4 },
      { id: "suite", name: "Executive Suite", capacity: 4, available: 2 }
    ] } });
  });

  const datesSchema = z.object({
    propertyId: z.string().min(1),
    roomTypeId: z.string().min(1),
    checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
  }).refine(v => v.checkOut > v.checkIn, { message: "checkOut must be after checkIn" });

  app.post("/api/v1/holds", authenticate, (req, res) => {
    const parsed = datesSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid hold", details: parsed.error.flatten() } });
    const active = [...holds.values()].filter(h => h.status === "active" && h.propertyId === parsed.data.propertyId && h.roomTypeId === parsed.data.roomTypeId && h.checkIn < parsed.data.checkOut && h.checkOut > parsed.data.checkIn);
    if (active.length >= 2) return res.status(409).json({ error: { code: "NO_AVAILABILITY", message: "Room is unavailable for these dates" } });
    const hold: Hold = { id: randomUUID(), ...parsed.data, expiresAt: Date.now() + 10 * 60 * 1000, status: "active" };
    holds.set(hold.id, hold);
    res.status(201).json({ data: hold });
  });

  app.post("/api/v1/reservations", authenticate, (req, res) => {
    const schema = z.object({
      propertyId: z.string().min(1),
      roomTypeId: z.string().min(1),
      checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      holdId: z.string().uuid().optional(),
      guests: z.array(z.object({ name: z.string().min(1), email: z.string().email() })).min(1),
      amount: z.number().positive()
    }).refine(v => v.checkOut > v.checkIn, { message: "checkOut must be after checkIn" });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid reservation", details: parsed.error.flatten() } });
    if (parsed.data.holdId) {
      const hold = holds.get(parsed.data.holdId);
      if (!hold || hold.status !== "active" || hold.expiresAt <= Date.now()) {
        if (hold) hold.status = "expired";
        return res.status(410).json({ error: { code: "HOLD_EXPIRED", message: "Inventory hold has expired" } });
      }
    }
    const conflicting = [...bookings.values()].filter(b => b.status === "confirmed" && b.propertyId === parsed.data.propertyId && b.roomTypeId === parsed.data.roomTypeId && b.checkIn < parsed.data.checkOut && b.checkOut > parsed.data.checkIn);
    if (conflicting.length >= 2) return res.status(409).json({ error: { code: "OVERBOOKING_PROTECTED", message: "Room is already reserved for these dates" } });
    const user = (req as express.Request & { user: User }).user;
    const booking: Booking = { id: randomUUID(), travelerId: user.id, propertyId: parsed.data.propertyId, roomTypeId: parsed.data.roomTypeId, checkIn: parsed.data.checkIn, checkOut: parsed.data.checkOut, status: "confirmed", amount: parsed.data.amount };
    bookings.set(booking.id, booking);
    if (parsed.data.holdId) holds.get(parsed.data.holdId)!.status = "expired";
    res.status(201).json({ data: booking });
  });

  app.get("/api/v1/reservations/me", authenticate, (req, res) => {
    const user = (req as express.Request & { user: User }).user;
    res.json({ data: [...bookings.values()].filter(b => b.travelerId === user.id) });
  });

  app.get("/api/v1/reservations/:id", authenticate, (req, res) => {
    const bookingId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const booking = bookings.get(bookingId);
    const user = (req as express.Request & { user: User }).user;
    if (!booking) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Reservation not found" } });
    if (booking.travelerId !== user.id && !["support", "admin", "property_manager"].includes(user.role)) return res.status(403).json({ error: { code: "FORBIDDEN", message: "Cannot access this reservation" } });
    res.json({ data: booking });
  });

  app.post("/api/v1/reservations/:id/cancel", authenticate, (req, res) => {
    const bookingId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const booking = bookings.get(bookingId);
    const user = (req as express.Request & { user: User }).user;
    if (!booking) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Reservation not found" } });
    if (booking.travelerId !== user.id && !["support", "admin", "property_manager"].includes(user.role)) return res.status(403).json({ error: { code: "FORBIDDEN", message: "Cannot cancel this reservation" } });
    booking.status = "cancelled";
    res.json({ data: booking, refund: { status: "pending", amount: booking.amount } });
  });

  app.post("/api/v1/auth/dev-login", (req, res) => {
    const schema = z.object({ role: z.enum(["traveler", "property_manager", "support", "admin"]).default("traveler") });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid role" } });
    const user = { id: parsed.data.role === "traveler" ? "traveler-1" : `${parsed.data.role}-1`, role: parsed.data.role };
    const token = jwt.sign(user, process.env.JWT_SECRET || "local-development-secret", { expiresIn: "1h" });
    res.json({ data: { token, user } });
  });

  app.post("/api/v1/payments/sandbox", authenticate, (req, res) => {
    const parsed = z.object({ reservationId: z.string(), outcome: z.enum(["success", "failure"]).default("success") }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid payment" } });
    res.json({ data: { id: randomUUID(), reservationId: parsed.data.reservationId, status: parsed.data.outcome === "success" ? "paid" : "failed" } });
  });

  app.use((_req, res) => res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found" } }));
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof ZodError) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } });
    res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred", requestId: randomUUID() } });
  });
  return app;
}
