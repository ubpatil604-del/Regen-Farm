-- ============================================================================
-- RFIN Gadag Bengal Gram Operational Workbench — Migration 004
-- Auth Upgrade 2: Continue with Google (Supabase OAuth) Profile Metadata
-- ============================================================================

BEGIN;

ALTER TABLE public.farmer_accounts
    ADD COLUMN IF NOT EXISTS avatar_url TEXT,
    ADD COLUMN IF NOT EXISTS auth_provider TEXT NOT NULL DEFAULT 'email',
    ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE public.farmer_accounts
SET onboarding_completed = (default_taluk_id IS NOT NULL)
WHERE onboarding_completed IS DISTINCT FROM (default_taluk_id IS NOT NULL)
  AND default_taluk_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_full_name TEXT;
    v_avatar_url TEXT;
    v_provider TEXT;
    v_taluk_raw TEXT;
    v_taluk TEXT;
    v_lang TEXT;
    v_onboarding BOOLEAN;
BEGIN
    v_full_name := coalesce(
        nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
        nullif(trim(new.raw_user_meta_data->>'name'), ''),
        nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
        'Gadag Farmer'
    );

    v_avatar_url := coalesce(
        nullif(trim(new.raw_user_meta_data->>'avatar_url'), ''),
        nullif(trim(new.raw_user_meta_data->>'picture'), '')
    );

    v_provider := coalesce(
        nullif(trim(new.raw_app_meta_data->>'provider'), ''),
        'email'
    );

    v_taluk_raw := lower(trim(coalesce(new.raw_user_meta_data->>'default_taluk_id', '')));
    v_taluk := CASE
        WHEN v_taluk_raw IN (
            'gadag', 'rona', 'nargund', 'shirahatti', 'mundaragi', 'gajendragad', 'lakshmeshwar'
        ) THEN v_taluk_raw
        ELSE NULL
    END;

    v_onboarding := (v_taluk IS NOT NULL);

    v_lang := CASE
        WHEN lower(trim(coalesce(new.raw_user_meta_data->>'preferred_lang', ''))) = 'kn' THEN 'kn'
        ELSE 'en'
    END;

    INSERT INTO public.farmer_accounts (
        id,
        full_name,
        email,
        phone,
        avatar_url,
        auth_provider,
        default_taluk_id,
        preferred_lang,
        onboarding_completed
    )
    VALUES (
        new.id,
        v_full_name,
        new.email,
        nullif(trim(new.raw_user_meta_data->>'phone'), ''),
        v_avatar_url,
        v_provider,
        v_taluk,
        v_lang,
        v_onboarding
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

COMMIT;
