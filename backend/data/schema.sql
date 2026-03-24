-- Little Heroes auth: users table for signup/login.
-- Run this against your PostgreSQL database (e.g. psql -f backend/data/schema.sql).
-- Use DATABASE_URL in .env to connect from the app.

CREATE TABLE IF NOT EXISTS users (
  id         SERIAL PRIMARY KEY,
  email      VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
