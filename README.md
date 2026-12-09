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

## 3. Production Deployment (Render / Railway + Vercel)

### Step A — Deploy Backend (Render or Railway)

1. Push this repository to GitHub (or select **New + -> Blueprint** in Render using the root `render.yaml` which pre-configures `rfin-gadag-bengalgram-api` automatically!).
2. If configuring manually: connect your repository with **Root Directory** set to `backend` and choose either **Docker** (`backend/Dockerfile`) or **Python Web Service** (`backend/Procfile`: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`).
3. Configure Environment Variables in Render/Railway (never commit `.env` files):
   - `APP_ENV=production`
   - `SUPABASE_URL=https://your-project-ref.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>`
   - `SUPABASE_STORAGE_BUCKET=leaf-images`
   - `OPENWEATHER_API_KEY=<optional-openweathermap-key>` *(leave unset to use built-in keyless Open-Meteo live weather)*
   - `GEMINI_API_KEY=<optional-gemini-vision-key>` *(recommended for accurate Bengal gram vs other-crop verification; falls back to OpenCV HSV foliage check when blank)*
   - `ALLOWED_ORIGINS=https://your-vercel-app.vercel.app` *(exact HTTPS origin, no trailing slash)*
4. Verify `GET https://your-backend-domain/api/health` returns `supabase_connected: true`.

### Step B — Deploy Frontend (Vercel)

1. Import the repository into Vercel with **Root Directory** set to `frontend` (`frontend/vercel.json` handles React Router SPA rewrites and immutable `/assets/*` caching).
2. Configure Environment Variables in Vercel:
   - `VITE_API_BASE_URL=https://your-backend-domain` *(no trailing slash)*
   - `VITE_SUPABASE_URL=https://your-project-ref.supabase.co`
   - `VITE_SUPABASE_ANON_KEY=<your-anon-key>`
   - `VITE_SUPABASE_LEAF_BUCKET=leaf-images`
3. Deploy and confirm `ALLOWED_ORIGINS` on your backend matches the exact live Vercel URL (including any custom domain).
