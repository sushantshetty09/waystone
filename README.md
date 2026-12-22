# Waystone

Live freight tracking, marked every 30 km.

Send a driver a link. Waystone follows the trip from their phone, splits the route into 30 km segments, and warns dispatch when a truck stops, drops offline or runs late.

Waystone was previously called Astra Flow.

## What it does

*   **Tracking from a phone link:** the driver opens a WhatsApp or SMS link and taps start. Nothing to install. Positions go out every 10 seconds.
*   **Dead zones covered:** positions are saved on the phone while offline and sync on reconnect. The map shows a predicted position in the meantime.
*   **Alerts with a reason:** warnings at 45 minutes without movement, critical at 2 hours, with weather and traffic checked first.
*   **Control tower:** a fleet map, shipments, alerts and a war room for critical trips.
*   **Shipment assistant:** ask about any shipment, powered by Google Gemini.

## Technology Stack

Waystone utilizes a modern, decoupled microservices architecture:

### 1. Frontend (Control Tower & Driver App)
*   **Framework:** [Next.js 14](https://nextjs.org/) (App Router)
*   **Styling:** Tailwind CSS + Vanilla CSS Modules
*   **Mapping:** Leaflet & React-Leaflet
*   **Icons:** Lucide React

### 2. Backend (Core API & AI Engine)
*   **Framework:** [FastAPI](https://fastapi.tiangolo.com/) (Python)
*   **AI Integration:** Google Gemini API
*   **Database:** Supabase (PostgreSQL)

### 3. WebSocket Server (Real-Time Relay)
*   **Environment:** Node.js
*   **Library:** Socket.IO
*   **State:** Redis/In-memory caching for live coordinates

---

## Getting Started (Local Development)

### Prerequisites
*   Node.js (v18+)
*   Python (3.10+)
*   Supabase Account
*   Google Gemini API Key

### 1. Clone the Repository
```bash
git clone https://github.com/sushantshetty09/MAKSAD.git
cd MAKSAD
```

### 2. Setup the FastAPI Backend
```bash
cd api
python -m venv venv
source venv/bin/activate  # On Windows use: venv\Scripts\activate
pip install -r requirements.txt
```
Create an `api/.env` file:
```env
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_KEY=your_supabase_service_key
```
Run the backend:
```bash
uvicorn main:app --reload --port 8000
```

### 3. Setup the WebSocket Server
```bash
cd ws-server
npm install
```
Create a `ws-server/.env` file with your Supabase credentials.
Run the relay server:
```bash
npm start
```

### 4. Setup the Next.js Frontend
```bash
cd frontend
npm install
```
Create a `frontend/.env.local` file:
```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
NEXT_PUBLIC_API_URL=http://localhost:8000/api
NEXT_PUBLIC_WS_URL=http://localhost:3001
```
Start the Next.js development server:
```bash
npm run dev
```

Visit `http://localhost:3000` to view the application!

### Security setup (once per Supabase project)
1. Run `supabase/schema.sql` on a fresh project, or `supabase/migration_security_lockdown.sql` on an existing one. This removes the public read and write access.
2. In Supabase, go to Authentication, turn off "Allow new users to sign up", and create each staff member under Users.
3. For each staff member, set their **App Metadata** to `{"role": "staff"}`. Only these accounts can open the control tower or create shipments.
4. Keep `SUPABASE_SERVICE_KEY` and `GEMINI_API_KEY` on the server only. Never put them in a `NEXT_PUBLIC_` variable.

---

## Deployment (Render)

Waystone deploys to [Render](https://render.com/) using the included `render.yaml` Blueprint.

1.  Connect your GitHub repository to Render.
2.  Click **New +** -> **Blueprint**.
3.  Select this repository. Render will automatically detect the 3 microservices.
4.  Provide the requested environment variables (Supabase Keys, Gemini Keys) in the Render dashboard.
5.  Deploy!

> The Render services in `render.yaml` and the URLs in `netlify.toml` still use their original `astra-flow-*` names. Renaming them creates new services at new URLs, so change both files together if you do.

## Contributing
Contributions are always welcome! Feel free to open a Pull Request or submit an Issue if you find a bug.

## License

Copyright (c) 2026 Sushant. You may use Waystone, but you may not modify, redistribute or create derivative works from it without written permission. See [LICENSE](LICENSE).
