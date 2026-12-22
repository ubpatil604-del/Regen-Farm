-- ============================================================================
-- RFIN Gadag Bengal Gram (KadaleKendra) — Migration 005
-- Bilingual Kannada & English Voice Accessibility Layer (kn-IN & en-IN)
-- Adds voice provenance columns on `field_logs` and audited `voice_sessions`.
-- Note: `public.taluks.id` is TEXT ('gadag', 'rona', ...), so `taluk_id` uses TEXT FK.
-- ============================================================================

BEGIN;

-- 1. Extend field_logs to distinguish spoken-dictated entries from typed notes
ALTER TABLE public.field_logs
    ADD COLUMN IF NOT EXISTS input_mode TEXT NOT NULL DEFAULT 'text',
    ADD COLUMN IF NOT EXISTS spoken_transcript TEXT;

ALTER TABLE public.field_logs
    DROP CONSTRAINT IF EXISTS field_logs_input_mode_check;

ALTER TABLE public.field_logs
    ADD CONSTRAINT field_logs_input_mode_check
    CHECK (input_mode IN ('text', 'voice'));

CREATE INDEX IF NOT EXISTS idx_field_logs_input_mode
    ON public.field_logs (input_mode, created_at DESC);

-- 2. Audited farmer voice sessions for dialect accuracy & write-confirmation safety
CREATE TABLE IF NOT EXISTS public.voice_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    taluk_id TEXT REFERENCES public.taluks(id) ON UPDATE CASCADE ON DELETE SET NULL,
    lang TEXT NOT NULL DEFAULT 'kn' CHECK (lang IN ('kn', 'en')),
    raw_transcript TEXT NOT NULL CHECK (char_length(trim(raw_transcript)) > 0),
    detected_intent TEXT NOT NULL CHECK (
        detected_intent IN (
            'check_apmc',
            'read_advisory',
            'open_disease_camera',
            'read_organic_remedy',
            'log_field_note',
            'unknown'
        )
    ),
    confidence NUMERIC(4, 3) CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
    confirmed_by_user BOOLEAN,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_voice_sessions_user_created
    ON public.voice_sessions (user_id, created_at DESC);

-- 3. Strict Row-Level Security (RLS) scoped to authenticated farmer's own rows
ALTER TABLE public.voice_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "voice_sessions_select_own" ON public.voice_sessions;
CREATE POLICY "voice_sessions_select_own"
    ON public.voice_sessions FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "voice_sessions_insert_own" ON public.voice_sessions;
CREATE POLICY "voice_sessions_insert_own"
    ON public.voice_sessions FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "voice_sessions_update_own" ON public.voice_sessions;
CREATE POLICY "voice_sessions_update_own"
    ON public.voice_sessions FOR UPDATE
    TO authenticated
    USING ((SELECT auth.uid()) = user_id)
    WITH CHECK ((SELECT auth.uid()) = user_id);

COMMIT;
