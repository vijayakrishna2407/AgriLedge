# AgriLedger

AgriLedger is a full-stack farmer daily sales and expense management application.

## Stack

- React 19, Vite, Tailwind CSS, React Router, Recharts, Lucide
- Node.js, Express
- SQLite local database
- JWT and bcryptjs
- PDFKit, ExcelJS, CSV export

## Installation

1. Install Node.js 20+.
2. Optionally copy `server/.env.example` to `server/.env`.
3. Install dependencies:

```powershell
cd client
npm install
cd ..\server
npm install
```

4. Create the SQLite database:

```powershell
cd server
npm run setup-db
```

## Run

Terminal 1:

```powershell
cd server
npm run dev
```

Terminal 2:

```powershell
cd client
npm run dev
```

Open `http://localhost:5173`.

## Main APIs

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/profile`
- `/api/vegetables`
- `/api/sales`
- `/api/expenses`
- `/api/reports/*`
- `/api/download/{pdf|excel|csv}`

Private endpoints require `Authorization: Bearer <JWT>`.

## Database backup and restore

Backup:

```powershell
Copy-Item server\data\agriledger.sqlite agriledger.sqlite.backup
```

Restore:

```powershell
Copy-Item agriledger.sqlite.backup server\data\agriledger.sqlite
```

## Deployment

- Build frontend with `npm run build` and serve `client/dist` behind HTTPS.
- Run backend with Node or PM2.
- Protect the SQLite database file and set secure environment variables.
- Set `JWT_SECRET` to a long random value and restrict CORS to the frontend domain.
