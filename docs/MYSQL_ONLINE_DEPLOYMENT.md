# Deploy ScholarHub with online PHP and MySQL

This deployment uses the Vercel frontend with a PHP API and MySQL/MariaDB on a
separate web host. XAMPP remains for local development; it cannot serve as the
database for public visitors while it is running only on a laptop.

## Requirements for the PHP/MySQL host

- PHP 8.1 or newer, PDO MySQL, cURL, sessions, Apache URL rewriting, and HTTPS.
- A MySQL/MariaDB database, phpMyAdmin, persistent private file storage, and
  support for 5 MB uploads.
- The API web root should point to the `xampp-api` directory. The included
  `.htaccess` routes `/api/...` requests and blocks direct access to private
  uploads and session files.

The portable MySQL schema is in `xampp-api/mysql_schema.sql`. It contains
table definitions only, not student rows. Import it only into a newly created,
empty hosted database because the dump includes `DROP TABLE IF EXISTS` lines.
Only transfer student data if the school approves that transfer; use test
accounts for initial checks.

After importing the schema into the new database, also import
`xampp-api/seed_reference_data.sql`. It adds only the eight school names used
by the app, so registration and Excel imports can resolve a school. It contains
no student or account records.

## PHP host settings

Set these values in the hosting control panel's PHP environment settings. Use
the exact database host/name/user supplied by the provider; do not assume the
database host is `localhost`.

```text
APP_ENV=production
SCHOLAR_DB_HOST=<host value from provider>
SCHOLAR_DB_PORT=3306
SCHOLAR_DB_NAME=<hosted database name>
SCHOLAR_DB_USER=<database user>
SCHOLAR_DB_PASSWORD=<database password>
SCHOLAR_ADMIN_EMAIL=<your admin email>
SCHOLAR_CORS_ORIGINS=https://<your Vercel custom domain>
SCHOLAR_COOKIE_SECURE=true
SCHOLAR_COOKIE_SAMESITE=Lax
SCHOLAR_STORAGE_DIR=<private directory outside the public web root>
SCHOLAR_SESSION_DIR=<private directory outside the public web root>
GEMINI_API_KEY=<server-side AI provider key>
# Optional: GEMINI_MODEL, OPENAI_API_KEY, OPENAI_MODEL
```

Keep the database password only in the hosting control panel. Never put it in
Vercel variables, frontend code, or GitHub. Keep uploaded student files and PHP
sessions outside the public web root where the provider allows it. The included
`.htaccess` is an additional block, not a replacement for private storage.
Keep the AI provider key in the PHP host environment too; the local MySQL API
uses it for both AI assistants and never sends it to the browser.

## Vercel settings

After the PHP API is online over HTTPS, set these Vercel project environment
variables for Production and redeploy:

```text
VITE_BACKEND=mysql
VITE_MYSQL_API_URL=https://<your API host>
VITE_ADMIN_EMAIL=<your admin email>
```

`VITE_MYSQL_API_URL` is the API host origin, without `/api` at the end. It is
public configuration, not a password. The API host must allow the exact
frontend origin in `SCHOLAR_CORS_ORIGINS`. Add the API hostname to the Vercel
Content Security Policy `connect-src` and `frame-src` allow-lists as well.

For reliable browser login cookies, use one custom domain for both sites, for
example `portal.example.edu` on Vercel and `api.example.edu` on the PHP host.
Using the default `vercel.app` domain with a completely unrelated API domain
can cause browsers to block cross-site session cookies.

## Check the complete flow

1. Open `https://<your API host>/api/health`; it should return `ok: true`.
2. Register a test user on the deployed site and confirm it appears in the
   hosted MySQL `users` table.
3. Sign in as admin and verify the registered account is visible.
4. Submit a test application and upload a test document. Confirm the row and
   file exist, and that the admin can open the file.
5. Only use real student data after the school approves the hosting and access
   setup.
