-- ============================================
-- Migration: Add contact_messages
-- Run this once in the Supabase SQL editor
-- ============================================

CREATE TABLE IF NOT EXISTS contact_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- No policies on purpose: only the backend's service key can read or write,
-- so the public anon key never exposes people's names and emails.
ALTER TABLE contact_messages ENABLE ROW LEVEL SECURITY;
