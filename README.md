# ScholarHub — Scholarship Information System

## Database design

The Supabase schema is in [supabase/schema.sql](supabase/schema.sql). Run it in Supabase SQL Editor before using cloud features. The requirements analysis, ERD, business rules, and normalization notes are in [supabase/ERD.md](supabase/ERD.md).

Copy `.env.example` to `.env` and set the Supabase URL and anon key to enable cloud authentication and data storage.

## Student AI assistant

The student-side assistant uses the `scholarhub-assistant` Supabase Edge Function. It answers general ScholarHub questions from a small, fixed support guide; it does not read student/application records or save chat messages in the app. Questions are sent to the configured AI provider, so students are warned not to submit passwords or private information. Harmful requests and requests for hidden system details are refused.

To enable it, add `OPENAI_API_KEY` as a Supabase Edge Function secret (never as a `VITE_` variable), then deploy the function with `supabase functions deploy scholarhub-assistant`. The default model is `gpt-5.4-mini`; you can set `OPENAI_MODEL` as another Edge Function secret if needed. AI responses may incur provider usage charges. Without the secret and deployed function, the chat UI directs students to the Help Center.
