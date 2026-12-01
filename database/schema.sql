CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(32) NOT NULL CHECK (role IN ('traveler','property_manager','support','admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  destination VARCHAR(255) NOT NULL,
  country VARCHAR(100) NOT NULL,
  latitude NUMERIC(9,6),
  longitude NUMERIC(9,6),
  active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE room_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id),
  name VARCHAR(255) NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  inventory_count INTEGER NOT NULL CHECK (inventory_count >= 0),
  UNIQUE(property_id, name)
);

CREATE TABLE inventory (
  property_id UUID NOT NULL REFERENCES properties(id),
  room_type_id UUID NOT NULL REFERENCES room_types(id),
  stay_date DATE NOT NULL,
  available_units INTEGER NOT NULL CHECK (available_units >= 0),
  PRIMARY KEY (room_type_id, stay_date)
);

CREATE TABLE holds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  traveler_id UUID NOT NULL REFERENCES users(id),
  room_type_id UUID NOT NULL REFERENCES room_types(id),
  check_in DATE NOT NULL,
  check_out DATE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  status VARCHAR(16) NOT NULL CHECK (status IN ('active','expired','converted')),
  CHECK (check_out > check_in)
);

CREATE TABLE reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  traveler_id UUID NOT NULL REFERENCES users(id),
  room_type_id UUID NOT NULL REFERENCES room_types(id),
  hold_id UUID REFERENCES holds(id),
  check_in DATE NOT NULL,
  check_out DATE NOT NULL,
  status VARCHAR(16) NOT NULL CHECK (status IN ('confirmed','cancelled','failed')),
  amount_minor BIGINT NOT NULL CHECK (amount_minor >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (check_out > check_in)
);

CREATE INDEX reservations_overlap_idx ON reservations(room_type_id, check_in, check_out) WHERE status = 'confirmed';
CREATE INDEX properties_destination_idx ON properties(destination);
CREATE INDEX holds_expiry_idx ON holds(status, expires_at);

CREATE TABLE reservation_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id UUID NOT NULL REFERENCES reservations(id),
  from_status VARCHAR(16),
  to_status VARCHAR(16) NOT NULL,
  actor_id UUID,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
