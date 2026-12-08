# ScholarHub - Scholarship Information System

## Database design

The Supabase schema is in [supabase/schema.sql](supabase/schema.sql). Run it in Supabase SQL Editor before using cloud features. The requirements analysis, ERD, business rules, and normalization notes are in [supabase/ERD.md](supabase/ERD.md).

Copy `.env.example` to `.env` and set the Supabase URL and anon key to enable cloud authentication and data storage.

For local XAMPP/MySQL development, see [XAMPP_SETUP.md](XAMPP_SETUP.md). To
connect the deployed frontend to an online PHP/MySQL backend, see
[MYSQL_ONLINE_DEPLOYMENT.md](MYSQL_ONLINE_DEPLOYMENT.md). XAMPP on a laptop is
not an online database host.

## AI assistants

ScholarHub has two student-facing AI helpers:

- The signed-in student assistant answers general questions from a fixed support guide. It does not read student or application records and does not save chat messages in ScholarHub.
- The account-registration assistant explains form fields and can review required fields and basic formats. Form review sends only field names and validation issue types to the AI service, never the values typed into the registration fields. Questions typed into its chat are sent to the AI provider, so users should not include names, email addresses, passwords, phone numbers, or other private details.

Both helpers use Supabase Edge Functions and require an `OPENAI_API_KEY` Supabase function secret. Set it with `supabase secrets set OPENAI_API_KEY`, then deploy the functions from the repository root with `supabase functions deploy`. The registration helper is public because account creation happens before login; it does not access the database, and its request is limited to short form-help questions and allowlisted validation codes. The signed-in assistant requires a logged-in user. The functions use moderation and can refuse private, harmful, or unrelated requests.

The default model is `gpt-5.4-mini`; you can set `OPENAI_MODEL` as a Supabase function secret if needed. AI responses may incur provider usage charges. Pushing frontend changes to GitHub triggers Vercel, but it does not deploy Supabase functions. Until the Supabase secret and functions are configured, the AI helpers will show an unavailable message; the registration form's basic local checks still work.
