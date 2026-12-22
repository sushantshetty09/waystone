-- ============================================
-- Migration: security lockdown
-- Run once in the Supabase SQL editor.
-- Removes the policies that let the public anon key read, write and delete
-- every table. Only the backend's service key (which bypasses RLS) can access
-- data afterwards. The browser reads live updates through the relay server.
-- ============================================

DROP POLICY IF EXISTS "Service role full access" ON shipments;
DROP POLICY IF EXISTS "Service role full access" ON route_segments;
DROP POLICY IF EXISTS "Service role full access" ON location_pings;
DROP POLICY IF EXISTS "Service role full access" ON driver_status_log;
DROP POLICY IF EXISTS "Service role full access" ON alerts;
DROP POLICY IF EXISTS "Service role full access" ON tracking_sessions;

DROP POLICY IF EXISTS "Anon read shipments" ON shipments;
DROP POLICY IF EXISTS "Anon read tracking sessions" ON tracking_sessions;
DROP POLICY IF EXISTS "Anon read location pings" ON location_pings;
DROP POLICY IF EXISTS "Anon read alerts" ON alerts;
DROP POLICY IF EXISTS "Anon read route segments" ON route_segments;
DROP POLICY IF EXISTS "Anon read driver status" ON driver_status_log;

-- Belt and braces: no role except the service role may touch these tables.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
