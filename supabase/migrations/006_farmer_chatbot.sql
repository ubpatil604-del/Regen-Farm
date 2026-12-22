-- ============================================================================
-- RFIN Gadag Bengal Gram (KadaleKendra) — Migration 006
-- Grounded Bilingual Farmer Assistant Chatbot ("Kadale Sathi" / ಕಡಲೆ ಸಾಥಿ)
-- Adds multi-turn conversations, cited messages, and KVK escalation queue.
-- Note: `public.taluks.id` is TEXT ('gadag', 'rona', ...), so `taluk_id` uses TEXT FK.
-- ============================================================================

BEGIN;

-- 1. Multi-turn conversation state & slot tracking per authenticated farmer
CREATE TABLE IF NOT EXISTS public.chat_conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    taluk_id TEXT REFERENCES public.taluks(id) ON UPDATE CASCADE ON DELETE SET NULL,
    lang TEXT NOT NULL DEFAULT 'kn' CHECK (lang IN ('kn', 'en')),
    active_topic TEXT,
    slots_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    unclear_count INTEGER NOT NULL DEFAULT 0 CHECK (unclear_count >= 0),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'escalated', 'resolved')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_conversations_user_updated
    ON public.chat_conversations (user_id, updated_at DESC);

-- 2. Individual farmer & assistant messages with evidence-type provenance
CREATE TABLE IF NOT EXISTS public.chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES public.chat_conversations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('farmer', 'assistant')),
    input_mode TEXT NOT NULL DEFAULT 'text' CHECK (input_mode IN ('text', 'voice', 'chip')),
    content_text TEXT NOT NULL CHECK (char_length(trim(content_text)) > 0),
    evidence_type TEXT CHECK (
        evidence_type IS NULL OR evidence_type IN (
            'live_data',
            'verified_guide',
            'general_tip',
            'expert_help'
        )
    ),
    source_ref TEXT,
    quick_replies JSONB NOT NULL DEFAULT '[]'::jsonb,
    needs_confirmation BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_conversation_created
    ON public.chat_messages (conversation_id, created_at ASC);

-- 3. Escalation requests for KVK Hulkoti / Gadag extension workers
CREATE TABLE IF NOT EXISTS public.chat_escalations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID REFERENCES public.chat_conversations(id) ON DELETE SET NULL,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    taluk_id TEXT REFERENCES public.taluks(id) ON UPDATE CASCADE ON DELETE SET NULL,
    topic TEXT,
    summary TEXT NOT NULL CHECK (char_length(trim(summary)) > 0),
    farmer_phone TEXT,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_review', 'answered')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_escalations_status_created
    ON public.chat_escalations (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_chat_escalations_user_created
    ON public.chat_escalations (user_id, created_at DESC);

-- 4. Strict Row-Level Security (RLS) scoped to each farmer's own records
ALTER TABLE public.chat_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_escalations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "chat_conversations_select_own" ON public.chat_conversations;
CREATE POLICY "chat_conversations_select_own"
    ON public.chat_conversations FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "chat_conversations_insert_own" ON public.chat_conversations;
CREATE POLICY "chat_conversations_insert_own"
    ON public.chat_conversations FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "chat_conversations_update_own" ON public.chat_conversations;
CREATE POLICY "chat_conversations_update_own"
    ON public.chat_conversations FOR UPDATE
    TO authenticated
    USING ((SELECT auth.uid()) = user_id)
    WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "chat_messages_select_own" ON public.chat_messages;
CREATE POLICY "chat_messages_select_own"
    ON public.chat_messages FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "chat_messages_insert_own" ON public.chat_messages;
CREATE POLICY "chat_messages_insert_own"
    ON public.chat_messages FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "chat_escalations_select_own" ON public.chat_escalations;
CREATE POLICY "chat_escalations_select_own"
    ON public.chat_escalations FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "chat_escalations_insert_own" ON public.chat_escalations;
CREATE POLICY "chat_escalations_insert_own"
    ON public.chat_escalations FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "chat_escalations_update_own" ON public.chat_escalations;
CREATE POLICY "chat_escalations_update_own"
    ON public.chat_escalations FOR UPDATE
    TO authenticated
    USING ((SELECT auth.uid()) = user_id)
    WITH CHECK ((SELECT auth.uid()) = user_id);

COMMIT;
