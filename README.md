# hotel management system
projected by Yizhou(Johnny) Chen

## Deployment preparation

The backend requires Java 17, MySQL, and Redis. The staff application is a
static Vite build; the customer application runs on a Next.js server. Keep the
backend and database on private networks. Terminate HTTPS at a trusted reverse
proxy and forward only the intended public and staff routes.

Set these values in the deployment environment or secret manager. The examples
are placeholders, not usable credentials:

| Service | Required configuration |
| --- | --- |
| Backend | `SPRING_PROFILES_ACTIVE=prod`, `DB_URL=jdbc:mysql://<database-host>:3306/<database>`, `DB_USERNAME=<dedicated-user>`, `DB_PASSWORD=<secret>`, `REDIS_HOST=<redis-host>`, `REDIS_PORT=6379`, `REDIS_PASSWORD=<secret>`, `JWT_SECRET=<unique-random-key-of-at-least-32-bytes>`, `HOTEL_TIME_ZONE=<hotel-IANA-zone>` |
| Backend CORS | `INTERNAL_ALLOWED_ORIGINS=https://<staff-host>`; set `PUBLIC_ALLOWED_ORIGINS` only if browsers call the backend directly. The customer BFF normally calls it server-side. |
| Customer server | `BACKEND_BASE_URL=http://<private-backend-host>:8080` (server-only; never prefix with `NEXT_PUBLIC_`) |
| Staff build | `VITE_BACKEND_BASE_URL=https://<staff-api-host>` if the static site calls the backend directly; configure its CORS origin above. Do not place secrets in `VITE_*`. |

Optional backend settings include `JWT_EXPIRATION_MS`, `DB_POOL_MAX_SIZE`,
`DB_POOL_MIN_IDLE`, `HOTEL_LOG_LEVEL`, and `CMS_MEDIA_LOCAL_ROOT`. Do not reuse
development keys or passwords. The `prod` profile disables automatic Flyway
baseline on a nonempty unmanaged schema. Review migration history and take a
database backup before an upgrade; do not point a first production startup at
an unversioned legacy database without a separate migration plan.

1. Start MySQL and Redis, then build the backend with `hotel-backend/mvnw.cmd
   -DskipTests package` (or `./mvnw -DskipTests package` on Unix).
2. Start the backend with
   `java -jar hotel-backend/target/hotel-backend-0.0.1-SNAPSHOT.jar`
   and the environment above. Flyway migrations run before the application is
   ready. Verify `GET /api/health/ready` returns 200. A 503 means a required
   database or Redis connection is unavailable; inspect the backend startup
   log without enabling DEBUG in production.
3. In `hotel-frontend/staff-admin`, run `npm ci && npm run build` and serve
   `dist/` with SPA fallback to `index.html`.
4. In `hotel-frontend/public-web`, run `npm ci && npm run build`, then start
   the server with `npm run start`. Set `BACKEND_BASE_URL` at runtime.

`/api/health` checks only that the process responds. `/api/health/ready`
checks MySQL and Redis. Redis display caches can fail soft, but authentication
rate limiting needs Redis; treat readiness failure as a deployment incident.

The only implemented online payment adapter is the signed development MOCK
provider. It and its refund endpoint are excluded from the `prod` profile.
Customer online checkout therefore requires a separately integrated and
verified production provider before accepting live reservations. Do not use a
Mock webhook secret as a substitute for a real provider.
