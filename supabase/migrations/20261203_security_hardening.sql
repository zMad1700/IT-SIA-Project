-- Migration: 20261203_security_hardening.sql
-- Enforces server-side storage limits and allowed MIME types for renewal document uploads.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'renewal-documents',
  'renewal-documents',
  false,
  2097152,
  array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = 2097152,
    allowed_mime_types = array['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
