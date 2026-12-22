-- ============================================================================
-- RFIN Gadag Bengal Gram (KadaleKendra) — Migration 007
-- Security & Performance Advisor Hardening:
-- 1. Lock search_path on public.set_farmer_accounts_updated_at()
-- 2. Add covering indexes for foreign keys flagged by Supabase Advisor
-- ============================================================================

BEGIN;

ALTER FUNCTION public.set_farmer_accounts_updated_at()
    SET search_path = public, pg_temp;

CREATE INDEX IF NOT EXISTS idx_chat_conversations_taluk_id
    ON public.chat_conversations (taluk_id);

CREATE INDEX IF NOT EXISTS idx_chat_escalations_conversation_id
    ON public.chat_escalations (conversation_id);

CREATE INDEX IF NOT EXISTS idx_chat_escalations_taluk_id
    ON public.chat_escalations (taluk_id);

CREATE INDEX IF NOT EXISTS idx_chat_messages_user_id
    ON public.chat_messages (user_id);

CREATE INDEX IF NOT EXISTS idx_voice_sessions_taluk_id
    ON public.voice_sessions (taluk_id);

COMMIT;
