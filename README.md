# RFIN — Gadag Bengal Gram Operational Workbench

Operational agronomic, foliar disease screening, and APMC price intelligence workbench strictly locked to **Bengal Gram** (*Cicer arietinum* / ಕಡಲೆ) in **Gadag District, Karnataka** (7 taluks, 5 APMCs, 5 approved cultivars).

---

## Monorepo Layout

```text
rfin-gadag-bengalgram/
├── PROJECT_RULES.md          # Domain lock & Anti-AI-Slop UI contract
├── supabase/
│   ├── schema.sql            # 6 normalized tables, indexes, RLS, leaf-images bucket
│   └── seed_gadag.sql        # 7 taluks, 8-week 5-APMC prices, 5 field_logs
├── backend/
│   ├── app/                  # FastAPI routers, Pydantic v2 schemas, agronomy/vision services
│   ├── data/                 # Optional custom Bengal gram CSV & model weights (*.pkl/*.onnx)
│   ├── tests/                # pytest API & domain test suite
│   ├── requirements.txt
│   ├── Procfile
│   ├── Dockerfile
│   └── .env.example
└── frontend/
    ├── src/                  # React 19 + Vite bilingual (EN/KN) workbench
    ├── vercel.json           # SPA rewrites for React Router
    ├── package.json
    └── .env.example
```

---

## 1. Supabase SQL & Storage Setup

1. Create a new Supabase project and open **SQL Editor -> New query**.
2. Copy and run the full contents of `supabase/schema.sql`.
3. Open a new query tab, copy and run the full contents of `supabase/seed_gadag.sql`.
4. Confirm all 6 tables (`taluks`, `farm_profiles`, `advisory_records`, `leaf_scans`, `apmc_prices`, `field_logs`) and the public `leaf-images` bucket exist:

```sql
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('taluks', 'farm_profiles', 'advisory_records', 'leaf_scans', 'apmc_prices', 'field_logs')
ORDER BY tablename;

SELECT id, name, public FROM storage.buckets WHERE id = 'leaf-images';
SELECT 'taluks' AS tbl, COUNT(*) FROM public.taluks
UNION ALL SELECT 'apmc_prices', COUNT(*) FROM public.apmc_prices
UNION ALL SELECT 'field_logs', COUNT(*) FROM public.field_logs;
```

*(Fallback: If your SQL role restricts writes to `storage.buckets`, create a Public bucket named `leaf-images` under **Storage -> New bucket**, then re-run the `storage.objects` policy block at the end of `supabase/schema.sql`.)*

---

## 2. Local Development (`uvicorn` + `vite`)

### Backend Setup

```bash
cd backend
python -m venv .venv
```

Activate the virtual environment and install dependencies:

- **Windows (PowerShell):**
  ```powershell
  .\.venv\Scripts\Activate.ps1
  pip install -r requirements.txt
  copy .env.example .env
  ```
- **macOS / Linux:**
  ```bash
  source .venv/bin/activate
  pip install -r requirements.txt
  cp .env.example .env
  ```

Edit `backend/.env` with your Supabase credentials:

```env
APP_ENV=development
API_HOST=0.0.0.0
API_PORT=8000
ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
SUPABASE_STORAGE_BUCKET=leaf-images
DATA_DIR=./data
# Optional: defaults to keyless Open-Meteo if left blank
OPENWEATHER_API_KEY=
# Optional: Gemini Vision key for strict Bengal Gram vs other-crop visual verification
GEMINI_API_KEY=
# Optional: email for keyless MyMemory EN<->KN translation API (raises free limit 5k -> 50k chars/day)
MYMEMORY_EMAIL=
```

Run backend tests and start the API server:

```bash
pytest -v
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Verify Swagger UI at `http://127.0.0.1:8000/docs` and health check at `http://127.0.0.1:8000/api/health`.

### Frontend Setup

```bash
cd frontend
npm install
```

Copy `.env.example` to `.env`:

```env
VITE_API_BASE_URL=http://127.0.0.1:8000
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
VITE_SUPABASE_LEAF_BUCKET=leaf-images
# Optional custom OSM tile provider override (default CARTO Positron needs no key)
VITE_MAP_TILE_URL=
VITE_MAP_API_KEY=
```

Run the Vite dev server and verify production build:

```bash
npm run dev
npm run build
```

---

## 3. Production Deployment (Vercel Full-Stack / Render)

### Live Production Endpoints (Vercel + Cloud Supabase `ap-south-1`)
- **Frontend:** `https://rfin-gadag-bengalgram.vercel.app`
- **Backend API:** `https://rfin-gadag-bengalgram-api.vercel.app` (Health: `/api/health`, Docs: `/docs`)

### Step A — Deploy Backend (Vercel Python or Render / Railway)

- **Vercel Python (`backend/vercel.json`):** Configured for `framework: "fastapi"` on Fluid Compute in Mumbai (`bom1`), matching Supabase `ap-south-1` (`backend/.vercelignore` excludes `.venv`, `.env*`, and tests; FastAPI accepts up to `15 MB` and the frontend automatically compacts photos over `3.5 MB` before upload to fit Vercel Functions' `4.5 MB` body limit). Deploy from `backend/` using `vercel deploy --prod`.
- **Render / Railway (`render.yaml`):** Push this repository to GitHub (or select **New + -> Blueprint** in Render using the root `render.yaml` which pre-configures `rfin-gadag-bengalgram-api`), or set **Root Directory** to `backend` with Docker (`backend/Dockerfile`) / `backend/Procfile` (`uvicorn app.main:app --host 0.0.0.0 --port $PORT`).

Configure these environment variables on your backend host (never commit `.env` files):
   - `APP_ENV=production`
   - `SUPABASE_URL=https://your-project-ref.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>`
   - `SUPABASE_STORAGE_BUCKET=leaf-images`
   - `OPENWEATHER_API_KEY=<optional-openweathermap-key>` *(leave unset to use built-in keyless Open-Meteo live weather)*
   - `GEMINI_API_KEY=<optional-gemini-vision-key>` *(recommended for accurate Bengal gram vs other-crop verification; falls back to OpenCV HSV foliage check when blank)*
   - `ALLOWED_ORIGINS=https://your-vercel-app.vercel.app` *(exact HTTPS origin, no trailing slash)*

Verify `GET https://your-backend-domain/api/health` returns `supabase_connected: true`.

### Step B — Deploy Frontend (Vercel)

1. Deploy from `frontend/` (`vercel deploy --prod`) or import the repository into Vercel with **Root Directory** set to `frontend` (`frontend/vercel.json` handles React Router SPA rewrites and immutable `/assets/*` caching).
2. Configure Environment Variables in Vercel:
   - `VITE_API_BASE_URL=https://your-backend-domain` *(no trailing slash)*
   - `VITE_SUPABASE_URL=https://your-project-ref.supabase.co`
   - `VITE_SUPABASE_ANON_KEY=<your-anon-key>`
   - `VITE_SUPABASE_LEAF_BUCKET=leaf-images`
3. Deploy and confirm `ALLOWED_ORIGINS` on your backend matches the exact live Vercel URL (including any custom domain).

---

## Google OAuth (`Continue with Google`) Configuration Checklist

Complete these one-time dashboard steps so PKCE Google Sign-In works in both local dev (`http://localhost:5173`) and live Vercel production (`https://rfin-gadag-bengalgram.vercel.app`):

### 1. Google Cloud Console (`APIs & Services -> Credentials`)
1. Configure the **OAuth Consent Screen** (`External`), add your app name (`RFIN Gadag Bengal Gram`), support email, and scopes (`openid`, `email`, `profile`).
2. Create an **OAuth 2.0 Client ID** (`Application type: Web application`).
3. Under **Authorized JavaScript origins**, add:
   - `http://localhost:5173`
   - `https://rfin-gadag-bengalgram.vercel.app` *(plus any custom domain)*
4. Under **Authorized redirect URIs**, add your Supabase Auth callback endpoint:
   - `https://scjqyxxfhwvvckkotivy.supabase.co/auth/v1/callback` *(replace with `<YOUR_SUPABASE_URL>/auth/v1/callback`)*
5. Copy the generated **Client ID** and **Client Secret**.

### 2. Supabase Dashboard (`Authentication`)
1. Go to **Authentication -> Sign In / Providers -> Google**, toggle **Enable Sign in with Google**, and paste the Google **Client ID** and **Client Secret**.
2. Go to **Authentication -> URL Configuration**:
   - **Site URL:** `https://rfin-gadag-bengalgram.vercel.app`
   - **Redirect URLs:** add both:
     - `http://localhost:5173/auth/callback`
     - `https://rfin-gadag-bengalgram.vercel.app/auth/callback`
3. Confirm migrations [003_farmer_accounts.sql](supabase/migrations/003_farmer_accounts.sql) and [004_google_oauth_profile.sql](supabase/migrations/004_google_oauth_profile.sql) are applied so `farmer_accounts` and `handle_new_user()` capture Google `full_name`, `avatar_url`, and trigger first-time Gadag taluk onboarding cleanly.

---

## Voice Accessibility Setup (`kn-IN` & `en-IN`)

The authenticated workbench (`/app/*`) includes bilingual Kannada & English Voice Input (`Hold to Speak` / `Tap Mode` + spoken `Yes / Retry` confirmation) and Spoken Output (`Listen` + `0.85x Slow` playback across all 5 views).

1. **Apply Database Migration:** Ensure [005_voice_accessibility.sql](supabase/migrations/005_voice_accessibility.sql) is applied (adds `input_mode` + `spoken_transcript` to `field_logs` and creates RLS-protected `voice_sessions`).
2. **Default Zero-Key Browser Mode (`VOICE_PROVIDER=browser_only`):** Works out of the box using browser Web Speech Recognition (`kn-IN` / `en-IN`), bounded `MediaRecorder` fallback (`<= 15s` max, `3.5s` silence auto-stop), and on-device `window.speechSynthesis`. When **Low-Bandwidth Mode** is active, playback always uses zero-data device TTS without downloading server audio.
3. **Optional Bhashini ULCA Production Upgrade:** Set these variables in `backend/.env`:
   - `VOICE_PROVIDER=bhashini`
   - `BHASHINI_USER_ID=<your-ulca-user-id>`
   - `BHASHINI_API_KEY=<your-ulca-api-key>`
