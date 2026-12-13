# ScholarHub - Scholarship Information System

## Database design

The Supabase schema is in [supabase/schema.sql](supabase/schema.sql). Run it in Supabase SQL Editor before using cloud features. The requirements analysis, ERD, business rules, and normalization notes are in [supabase/ERD.md](supabase/ERD.md).

Copy `.env.example` to `.env` and set the Supabase URL and anon key to enable cloud authentication and data storage.

For local XAMPP/MySQL development, see [docs/XAMPP_SETUP.md](docs/XAMPP_SETUP.md). To
connect the deployed frontend to an online PHP/MySQL backend, see
[docs/MYSQL_ONLINE_DEPLOYMENT.md](docs/MYSQL_ONLINE_DEPLOYMENT.md). XAMPP on a laptop is
not an online database host.

## AI assistants

ScholarHub has two student-facing AI helpers:

- The signed-in student assistant answers general questions from a fixed support guide. It does not read student or application records and does not save chat messages in ScholarHub.
- The account-registration assistant explains form fields and can review required fields and basic formats. Form review sends only field names and validation issue types to the AI service, never the values typed into the registration fields. Questions typed into its chat are sent to the AI provider, so users should not include names, email addresses, passwords, phone numbers, or other private details.

With the Supabase backend, both helpers use Supabase Edge Functions. Set `OPENAI_API_KEY` or `GEMINI_API_KEY` as a Supabase function secret, then deploy the functions from the repository root with `supabase functions deploy`. With the MySQL backend, both helpers use the PHP API and need `OPENAI_API_KEY` or `GEMINI_API_KEY` set only in the PHP host environment. The signed-in assistant requires a logged-in student. Neither assistant reads student records.

The default OpenAI model is `gpt-5.4-mini`; you can set `OPENAI_MODEL` or `GEMINI_MODEL` in the relevant server environment. AI responses may incur provider usage charges. Pushing frontend changes to GitHub triggers Vercel, but it does not deploy Supabase functions or configure AI provider keys. Until the selected backend has its AI provider key configured, the helpers show an unavailable message; the registration form's basic local checks still work.
