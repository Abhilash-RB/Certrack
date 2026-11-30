# CerTrack® · Certificates HQ

A React and TypeScript workspace for student certificates, event requests and approval history. The Express API keeps all three portals on the same PostgreSQL database.

## Run locally

The configured workspace preview runs at **http://127.0.0.1:5174** with the API on port 3302. Its local PostgreSQL container is `certrack-dev`, with records in the Docker volume `certrack-dev-data`. To restart this setup, run `docker start certrack-dev certrack-mail`, then `npm start` in `backend` and `npm run dev -- --host 127.0.0.1 --port 5174 --strictPort` in `frontend`. Keep the existing local `backend/.env` for this setup.

The development SMTP inbox is **http://127.0.0.1:58272** (Mailpit). Mail is captured on this machine. `frontend/.env.development.local` sets `VITE_API_BASE=/api` and `CERTRACK_DEV_PROXY=http://127.0.0.1:3302` for the preview.

### Fresh installation

Use Node.js 22.13 or newer, npm, and PostgreSQL with the `uuid-ossp` extension available. Create an empty database named `certrack`. In PowerShell:

```powershell
cd backend
npm ci
Copy-Item .env.example .env
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Set `DATABASE_URL` in `.env` to the connection string for your database. Copy the generated random value into `JWT_SECRET`. Apply the schema and seed development accounts:

```powershell
npm run schema
npm run seed
npm run dev
```

In a second terminal from the project root:

```powershell
cd frontend
npm ci
npm run dev
```

Open **http://localhost:5173**. The API defaults to **http://localhost:3001/api**. Set `FRONTEND_URL` to the exact frontend origin if you change it. To use another API address, set `window.CHQ_API_BASE` before the Vite entry script in `frontend/index.html`.

## Accounts and demo mode

The local seed provides **student@certrack.demo**, **teacher@certrack.demo**, and **admin@certrack.demo**, all with password **CerTrackDemo12!**. Select the matching role during login. Signup also supports each role as requested. Restrict privileged enrollment before opening signup to an untrusted audience.

With the API offline, those same credentials open a browser-local demo. Switch accounts in the same browser and origin to review a student's request as a teacher, then record notification as an admin. API responses, including credential errors and rate limits, stay on the API path. Demo records are stored under `certrack.demo.v1` and are independent of database records.

## Workflow upgrades

Students can attach PDF, JPG and PNG files up to 5 MB, tag and search certificates, track yearly leave usage, withdraw pending requests, download their edited resume, bookmark learning opportunities, and choose which credentials appear publicly. Public verification at `/verify/:code` exposes certificate metadata. The optional portfolio at `/u/:username` starts private.

Teacher queues follow the student's department. When no active teacher matches, the request goes to all active teachers. Rejection requires a remark. A different HOD in the same department can override a decision once. Pending requests support transactional bulk decisions. Teachers can filter requests, browse a month calendar and inspect a student's full history.

Admins manage active accounts, institute membership, HOD assignments, institute event types and yearly day limits. Import students from a UTF-8 CSV with headers `name,email,institute,department`. Preview and correct every row before confirming. Exports are available from Users, All requests and Analytics. Deleted institutes and certificates can be restored from Recently deleted or the eight-second Undo action.

The notification bell polls every 30 seconds. The daily job schedules expiry notices for 30, 7 and 0 days remaining. Certificate and expiry-date keys prevent duplicate reminders. The app records overlaps and events over seven days and warns when the proposed dates would exceed the student's limit. Approved days are inclusive, clipped to each calendar year.

## Upgrade an existing database

Keep the existing database and `.env`. Install updated dependencies with `npm ci` in both folders. In `backend`, run `npm run migrate`, then restart the backend and frontend. The migration is repeatable and preserves existing rows. Existing accounts retain access when verification is introduced. Use `npm run schema` for a fresh database. Run `npm run seed` for local demo data, including Engineering and Science, an expiring certificate and a flagged request.

The dev seed adds **hod@certrack.demo** and **science@certrack.demo**, both using the Teacher role and the shared development password. Demo mode works within one browser. File storage, server-rendered PDF, mail delivery and imports/exports require the live API.

## Environment and services

Copy settings from `backend/.env.example`. Use the same hostname for the frontend and API during development so the SameSite=Strict cookie can travel with credentialed requests. `FRONTEND_URL` must match the browser origin exactly. Set `VITE_API_BASE` in a frontend environment file or `window.CHQ_API_BASE` before the frontend entry script to override the API location. The preview at 127.0.0.1 uses that same hostname for the API.

| Setting | Purpose |
|---|---|
| DATABASE_URL, JWT_SECRET, HOST, PORT | PostgreSQL connection, random JWT signing secret of at least 32 characters, and API bind address/port |
| FRONTEND_URL, COOKIE_SECURE | CORS allowlist origin, email link base, and Secure cookie flag. Production always forces Secure and requires HTTPS. Use false only for loopback HTTP clients that require it. |
| STORAGE_DRIVER, UPLOAD_DIR | Set local for development, with a private writable upload directory. Production requires s3. Preserve the directory when restarting. |
| S3_BUCKET, AWS_REGION | Private attachment bucket and region. Grant GetObject, PutObject and DeleteObject on its objects. |
| AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_SESSION_TOKEN | Optional AWS SDK credential chain inputs. An IAM workload role also works. |
| SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD, MAIL_FROM | Nodemailer SMTP transport and sender. Use an SMTP test inbox in development. Secure means implicit TLS, typically on port 465. |
| CRON_SCHEDULE, COURSES_FEED_URL | Daily cron expression using server local time, and optional administrator-configured HTTP(S) RSS or JSON feed URL |
| SENTRY_DSN | Optional server error reporting |
| TEST_DATABASE_URL | Dedicated PostgreSQL database whose name ends in _test |
| ANTHROPIC_API_KEY | Reserved for the optional AI extension |

Verification links last 24 hours. Reset links last 30 minutes and are single-use. Configure SMTP to verify newly registered users. Seeded development accounts are already verified. Failed delivery is logged. For an admin notification the sent flag changes only after SMTP accepts the message. Ordinary request changes write a transactional mail queue that the API drains periodically.

Access JWTs expire after 15 minutes. Refresh cookies last 30 days, rotate on use and revoke their token family on reuse. Profiles offer logout across devices. The API checks active account status on protected requests. Public signup supports the original three roles. Limit privileged enrollment before allowing untrusted registrations.

## Jobs, build and tests

The running API schedules reminders and feed imports. Invoke `npm run jobs` in `backend` for an immediate pass. JSON feeds can be arrays or objects with an `items` array. Items accept title, type (Course or Contest), topic, HTTP(S) link, ISO date deadline and source. Imports upsert by link. RSS items use their feed title as source.

From the frontend folder run `npm run lint`, `npm test` and `npm run build`. Preview the production PWA using `npm run preview` with its origin set in FRONTEND_URL. Configure SPA fallback to index.html. Installability and service workers require HTTPS or localhost. The precached shell and per-account profile/certificate cache support read-only access to previously opened records offline. Signing out clears those caches.

For backend tests, provision an empty PostgreSQL database named certrack_test, set TEST_DATABASE_URL in the shell, then run `npm run lint` and `npm test` from backend. Jest applies the schema to that database, submits requests with Supertest, and uses a capturing mail transport. The tests write sample records and do not require SMTP, S3 or production credentials. CI runs these checks, frontend tests and the TypeScript production build on pushes and pull requests.

For deployment, set NODE_ENV=production. Terminate TLS at a loopback reverse proxy that replaces the forwarded protocol header, forward to the internal API port and configure an HTTPS frontend origin. Keep .env, private uploads, and production credentials outside the frontend and source control.
### Local demo and support contact

Use the Student, Teacher, or Admin button on the login page to explore linked sample records on this browser. The administrator totals include historical sample activity. The directory contains 30 example accounts and the request list contains 25 example requests. Reset demo data in the portal's Demo mode menu to restore the fixtures. File attachments stay in this browser's IndexedDB.

Set `VITE_SUPPORT_EMAIL` before building to display your support mailbox. The default is `support@certrack.example`. Apply the backend migrations to enable contact message storage.

