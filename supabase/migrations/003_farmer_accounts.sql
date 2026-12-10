-- ============================================================================
-- RFIN Gadag Bengal Gram Operational Workbench — Migration 003
-- Base Farmer Accounts Profile Table & Auth Trigger (Prerequisite for OAuth)
-- Target Table: public.farmer_accounts -> auth.users(id)
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.farmer_accounts (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) > 0),
    email TEXT,
    phone TEXT,
    default_taluk_id TEXT REFERENCES public.taluks(id) ON UPDATE CASCADE ON DELETE SET NULL,
    preferred_lang TEXT NOT NULL DEFAULT 'en' CHECK (preferred_lang IN ('en', 'kn')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_farmer_accounts_default_taluk
    ON public.farmer_accounts (default_taluk_id);

CREATE OR REPLACE FUNCTION public.set_farmer_accounts_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_farmer_accounts_updated_at ON public.farmer_accounts;
CREATE TRIGGER trg_farmer_accounts_updated_at
    BEFORE UPDATE ON public.farmer_accounts
    FOR EACH ROW
    EXECUTE FUNCTION public.set_farmer_accounts_updated_at();

ALTER TABLE public.farmer_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "farmer_accounts_select_own" ON public.farmer_accounts;
CREATE POLICY "farmer_accounts_select_own"
    ON public.farmer_accounts FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS "farmer_accounts_insert_own" ON public.farmer_accounts;
CREATE POLICY "farmer_accounts_insert_own"
    ON public.farmer_accounts FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS "farmer_accounts_update_own" ON public.farmer_accounts;
CREATE POLICY "farmer_accounts_update_own"
    ON public.farmer_accounts FOR UPDATE
    TO authenticated
    USING ((SELECT auth.uid()) = id)
    WITH CHECK ((SELECT auth.uid()) = id);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_full_name TEXT;
    v_taluk_raw TEXT;
    v_taluk TEXT;
    v_lang TEXT;
BEGIN
    v_full_name := coalesce(
        nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
        nullif(trim(new.raw_user_meta_data->>'name'), ''),
        nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
        'Gadag Farmer'
    );

    v_taluk_raw := lower(trim(coalesce(new.raw_user_meta_data->>'default_taluk_id', '')));
    v_taluk := CASE
        WHEN v_taluk_raw IN (
            'gadag', 'rona', 'nargund', 'shirahatti', 'mundaragi', 'gajendragad', 'lakshmeshwar'
        ) THEN v_taluk_raw
        ELSE NULL
    END;

    v_lang := CASE
        WHEN lower(trim(coalesce(new.raw_user_meta_data->>'preferred_lang', ''))) = 'kn' THEN 'kn'
        ELSE 'en'
    END;

    INSERT INTO public.farmer_accounts (
        id,
        full_name,
        email,
        phone,
        default_taluk_id,
        preferred_lang
    )
    VALUES (
        new.id,
        v_full_name,
        new.email,
        nullif(trim(new.raw_user_meta_data->>'phone'), ''),
        v_taluk,
        v_lang
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

COMMIT;
