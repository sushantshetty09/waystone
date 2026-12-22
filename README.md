<h1 align="center"><img src="docs/logo.svg" height="56" alt="Waystone logo" align="absmiddle"> Waystone</h1>

Live freight tracking, marked every 30 km.

Send a driver a link. The driver taps **Start trip** on their phone, and Waystone follows the truck, splits the route into 30 km segments, and warns dispatch when a truck stops, drops offline or runs late.


## Screenshots

| Control tower | Tracking | Staff sign-in |
| --- | --- | --- |
| ![Control tower](docs/screenshots/control-tower.png) | ![Tracking](docs/screenshots/tracking.png) | ![Sign in](docs/screenshots/sign-in.png) |


## What it does

- **Tracking from a phone link.** The driver opens a WhatsApp or SMS link and taps Start. Nothing to install. Positions are sent every 10 seconds.
- **Dead zones covered.** Positions are saved on the phone while offline and sync when the signal returns. The map shows a predicted position in the meantime.
- **Alerts with a reason.** Warnings at 45 minutes without movement and critical at 2 hours, with weather and road incidents checked first.
- **Control tower.** A fleet map, shipment table, alerts and a war room for critical trips.
- **Shipment assistant.** Staff can ask about any shipment. Answers come from Google Gemini through the server.

## Architecture

```mermaid
flowchart LR
    Driver["Driver phone<br/>(tracking link)"] -- "GPS pings (Socket.IO)" --> WS["Realtime relay<br/>Node.js + Socket.IO"]
    Customer["Customer / tracking page"] -- "HTTPS" --> Web
    Staff["Dispatch<br/>(staff sign-in)"] -- "HTTPS" --> Web

    Web["Frontend<br/>Next.js 15 (App Router)"] -- "/api" --> API["API<br/>FastAPI (Python)"]
    Web -- "/socket.io" --> WS
    Web -- "sign-in" --> Auth["Supabase Auth"]

    API -- "service key" --> DB[("Supabase<br/>PostgreSQL")]
    WS -- "service key" --> DB
    API -- "rule engine" --> DB

    API --> Ext["External services<br/>Nominatim, OSRM,<br/>Open-Meteo, Overpass,<br/>Gemini"]
    Web -. "map tiles" .-> OSM["OpenStreetMap"]
```

**How the pieces fit**

- **Frontend** (`frontend/`): the control tower, tracking page, driver page and shipment form. It reaches the API and relay through same-origin rewrites.
- **API** (`api/`): shipments, geocoding, routing, weather, traffic, the shipment assistant and a background rule engine that raises alerts. Staff-only routes check the caller's sign-in with Supabase.
- **Realtime relay** (`ws-server/`): receives driver pings, validates them, saves them and broadcasts them to anyone watching that shipment.
- **Database** (`supabase/`): row-level security is on and public access is off. Only the backend's service key can read or write data.

## Security

- Driver phone numbers and share tokens are never sent to public pages.
- Dispatch functions require a staff sign-in. The API checks it with Supabase on every request.
- All API inputs are validated. Public routes are rate limited. CORS only allows the listed sites.
- Keys stay on the server. The Gemini key and the service key are never sent to the browser.
- Security headers and a Content Security Policy are set on every page.

## Technology stack

| Part | Stack |
| --- | --- |
| Frontend | Next.js 15, React 18, Tailwind CSS v4, Leaflet, lucide-react, Supabase JS, socket.io-client |
| API | FastAPI, httpx, Supabase Python client, pydantic |
| Relay | Node.js, Socket.IO, Supabase JS |
| Data | Supabase (PostgreSQL) |
| Hosting | Netlify (frontend), Render (API and relay) |

## Getting started

### Prerequisites
- Node.js 20 or newer
- Python 3.12
- A Supabase project
- A Google Gemini API key (optional, for the assistant)

### 1. Clone the repository
```bash
git clone https://github.com/sushantshetty09/MAKSAD.git
cd MAKSAD
```

### 2. Set up the database
Run `supabase/schema.sql` on a new Supabase project. For an existing project, run `supabase/migration_security_lockdown.sql` and `supabase/migration_add_contact_messages.sql`.

### 3. Set up the API
```bash
cd api
python -m venv venv
source venv/bin/activate  # On Windows use: venv\Scripts\activate
pip install -r requirements.txt
```
Create `api/.env`:
```env
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_KEY=your_supabase_service_key
GEMINI_API_KEY=your_gemini_api_key
ALLOWED_ORIGINS=http://localhost:3000
```
Run it:
```bash
uvicorn main:app --reload --port 8000
```

### 4. Set up the realtime relay
```bash
cd ws-server
npm install
```
Create `ws-server/.env`:
```env
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_KEY=your_supabase_service_key
ALLOWED_ORIGINS=http://localhost:3000
```
Run it:
```bash
npm start
```

### 5. Set up the frontend
```bash
cd frontend
npm install
```
Create `frontend/.env.local`:
```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
NEXT_PUBLIC_API_URL=/api
NEXT_PUBLIC_WS_URL=http://localhost:3001
BACKEND_URL=http://localhost:8000
WS_URL=http://localhost:3001
```
Run it:
```bash
npm run dev
```
Open `http://localhost:3000`.

### 6. Create a staff account
In Supabase, turn off **Allow new users to sign up** under Authentication. Add each staff member under Users, then set their **App Metadata** to `{"role": "staff"}`. Only these accounts can open the control tower or create shipments.

## Deployment

- **Render:** `render.yaml` defines the API and relay. Set `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `GEMINI_API_KEY` and `ALLOWED_ORIGINS` in the Render dashboard.
- **Netlify:** `netlify.toml` builds the frontend and forwards `/api` and `/socket.io` to the Render services.

The Render services and Netlify redirects still use their original `astra-flow-*` names. Renaming them gives them new addresses, so change both files together.

## Project structure

```
api/            FastAPI backend, rule engine, geocoding, weather, security
frontend/       Next.js app: control tower, tracking, driver page, login
ws-server/      Socket.IO realtime relay
supabase/       Database schema and migrations
docs/           Screenshots and documentation assets
```

## Contributing

This project is not open for contributions. See the license below.

## License

Copyright (c) 2026 Sushant. You may use Waystone, but you may not modify, redistribute or create derivative works from it without written permission. See [LICENSE](LICENSE).
