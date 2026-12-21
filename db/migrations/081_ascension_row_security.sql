-- Deny direct client access; server-owned application access follows existing table policy.
alter table ascension_progress enable row level security;
alter table ascension_events enable row level security;
