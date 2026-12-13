# LabAssist API

REST API for the Expo mobile client. The backend uses Node.js 20+, Express, and the PostgreSQL database hosted by Supabase. It connects through `pg`; database credentials stay in this backend and must never be placed in the mobile app. Database sessions use the `Asia/Jakarta` timezone. Attendance photos remain in private server storage and require JWT authorization.

## Supabase setup

1. Create a Supabase project and set a strong database password.
2. In the Supabase Dashboard, open **Connect** and copy a PostgreSQL connection string:
   - Use **Direct connection** for a persistent backend with IPv6 connectivity.
   - Use **Session pooler** (port `5432`) when the backend network is IPv4-only. Use the exact host and username shown by Supabase.
   - Do not put the database connection string or any Supabase secret in the Expo frontend.
3. From this directory, create the local environment file and edit it:

   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```

   Set `DATABASE_URL` to the connection string from Supabase. Keep `DATABASE_SSL=true`. URL-encode reserved characters in the database password if required by the connection string. Replace `JWT_ACCESS_SECRET` with a random value of at least 32 characters. The other `ADMIN_*` values are used to bootstrap the first coordinator account.
4. Install dependencies, apply the schema to the selected Supabase database, create the coordinator account, and start the API:

   ```powershell
   npm ci
   npm run migrate
   npm run create-admin
   npm run dev
   ```

   `npm run migrate` creates the PostgreSQL tables, constraints, indexes, update triggers, and default settings. It is safe to rerun for this initial schema. It does not import data from an existing MySQL database.
5. Check `http://localhost:3000/api/health`. A successful response reports `status: "ok"` and the Jakarta timezone.

Keep `.env` out of source control. Remove `ADMIN_PASSWORD` from it after creating the coordinator account. The application stores uploaded photos in `private_uploads`, which must not be exposed as a public web directory.

## Run the Expo app

For an Android emulator, the default `frontend/.env.example` points to `http://10.0.2.2:3000/api`. For a physical Android device, set `EXPO_PUBLIC_API_URL` in `frontend/.env` to `http://<LAN-IP-komputer>:3000/api`, put both devices on the same network, and allow inbound connections to port 3000 in the computer firewall. Start the backend before launching Expo.

## API outline

- Public: `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/forgot-password`, `/auth/reset-password`, `GET /health`.
- Authenticated: `GET /me`, `PATCH /me/password`, `GET /dashboard`, `GET/POST /schedules`, `GET /announcements`, `GET /attendances`, `GET /stats`, `POST /attendances/{picket|teaching}/{check-in|check-out}`, `POST /leaves`, `GET /leaves`, `POST /swaps`, `GET /swaps`.
- Coordinator only: user approval, schedule creation/archive, announcement publishing/archive, leave/swap review, system settings, attendance CSV export, and review of protected media.

JSON responses use `{ "data": ... }`; errors use `{ "error": { "code": ..., "message": ... } }`. Multipart photo requests use field `photo`, must be camera-captured JPEG/PNG/WebP under 500 KB, and are validated using the file signature as well as request metadata.

The backend uses its database role and API authorization rather than Supabase Auth or the Supabase Data API. Public/`anon` and `authenticated` table access is revoked and row-level security is enabled; never expose `DATABASE_URL` to clients. Password reset delivery requires SMTP settings. Push notifications require an FCM provider and credentials and are not enabled until configured.

## Validation

```powershell
npm test
```

Database-backed endpoint tests and the migration require a valid Supabase `DATABASE_URL`. To use another PostgreSQL instance locally, set `DATABASE_SSL=false` only for that trusted local connection.
