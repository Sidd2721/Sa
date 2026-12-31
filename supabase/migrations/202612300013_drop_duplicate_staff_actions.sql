-- Drop obsolete foundation overload public.staff_actions(text, uuid, jsonb)
-- so PostgREST resolves named RPC calls to public.staff_actions(uuid, text, jsonb) unambiguously.
drop function if exists public.staff_actions(text, uuid, jsonb);
