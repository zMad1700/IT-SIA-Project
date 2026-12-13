# Local XAMPP / MySQL mode

This setup runs ScholarHub against the XAMPP MySQL database through the
included PHP API. Uploaded renewal files stay private under
`xampp-api/private_uploads/`; MySQL stores their metadata and file path.
XAMPP on your own computer is only reachable locally. An online Vercel build
needs the PHP API and MySQL hosted at a public HTTPS address before it can use
this same database mode.

## Start the local app

1. In XAMPP Control Panel, start **MySQL**. Apache is not needed for this local
   Vite + PHP development setup.
2. Confirm phpMyAdmin has the `scholarship_hub` database and its existing
   tables. The PHP API does not drop or recreate tables.
   If starting with a new empty database, import `xampp-api/mysql_schema.sql`
   first, then `xampp-api/seed_reference_data.sql` for the app's school list.
   For an existing database, run the one-time SQL in
   `xampp-api/migrations/20261210_add_excel_import_tracking.sql` using the
   phpMyAdmin **SQL** tab. It adds import category and timestamp columns to
   `users`; it does not erase records.
3. In the project root, create or edit `.env.local` and add:

   ```dotenv
   VITE_BACKEND=mysql
   VITE_ADMIN_EMAIL=your-own-email@example.com
   ```

   Do not copy Supabase service-role keys into this file.
4. Open one terminal in the project root and run:

   ```powershell
   New-Item -ItemType Directory -Force .\xampp-api\upload_tmp | Out-Null
   $uploadTemp = (Resolve-Path .\xampp-api\upload_tmp).Path
   & C:\xampp\php\php.exe -d "upload_tmp_dir=$uploadTemp" -S 127.0.0.1:8001 xampp-api/router.php
   ```

5. In another terminal, run `npm run dev`, then open `http://localhost:8080`.
   The browser reaches the PHP API through Vite's `/api` proxy; PHP connects to
   XAMPP MySQL at `127.0.0.1:3306`.

The default local DB connection is database `scholarship_hub`, user `root`, no
password, matching a standard XAMPP install. If yours differs, set the
`SCHOLAR_DB_HOST`, `SCHOLAR_DB_PORT`, `SCHOLAR_DB_NAME`, `SCHOLAR_DB_USER`, and
`SCHOLAR_DB_PASSWORD` variables in the environment used to launch PHP.

For the AI assistants in MySQL mode, set `GEMINI_API_KEY` or `OPENAI_API_KEY`
as a Windows environment variable, then restart the PHP API process. Keep this
key out of `.env.local`, Vercel frontend variables, and GitHub. The AI buttons
show a clear configuration error until a server-side provider key is available.

## Account notes

Register the email set in `VITE_ADMIN_EMAIL` through the app to create your
local administrator account. Other registrations receive the student role.
Existing users can sign in with the password they already set if the MySQL
`users.password` value is a PHP password hash. New registrations are stored in
`users` using `password_hash`. This local API cannot send password recovery
email; an administrator must reset a password through a trusted local process.
Do not expose this development API to the public internet.

To connect the deployed frontend to a hosted PHP/MySQL API, follow
[MYSQL_ONLINE_DEPLOYMENT.md](MYSQL_ONLINE_DEPLOYMENT.md). Do not expose this
local development API to the public internet.
