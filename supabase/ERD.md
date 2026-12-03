# ScholarHub database design

## Problem and requirements

ScholarHub is a scholarship-record system where students maintain a profile, see announcements and school renewal dates, send support requests, and apply to scholarship programs. Administrators manage student records, scholarship programs, requirements, announcements, renewal schedules, and application decisions.

## Entity-relationship diagram

```mermaid
erDiagram
  PROFILES ||--o{ APPLICATIONS : submits
  SCHOLARSHIPS ||--o{ APPLICATIONS : receives
  SCHOLARSHIPS ||--o{ REQUIREMENTS : defines
  APPLICATIONS ||--o{ APPLICATION_REQUIREMENTS : contains
  REQUIREMENTS ||--o{ APPLICATION_REQUIREMENTS : is_submitted_for
  PROFILES ||--o{ HELP_REQUESTS : sends
  PROFILES ||--o{ ANNOUNCEMENTS : publishes
  ANNOUNCEMENTS ||--o{ ANNOUNCEMENT_REACTIONS : receives
  PROFILES ||--o{ ANNOUNCEMENT_REACTIONS : makes
  SCHOOLS ||--o| RENEWAL_SCHEDULES : has
  SCHOOLS ||--o{ PROFILES : enrolls
```

## Entities and essential attributes

| Entity | Purpose | Key attributes |
|---|---|---|
| `profiles` | Student and admin account information | `id`, `email`, `role`, personal and academic details |
| `schools` | Canonical list of schools | `id`, `name` |
| `scholarships` | Scholarship programs managed by admin | `id`, `title`, `amount`, `deadline`, `status` |
| `requirements` | Requirements for one scholarship | `id`, `scholarship_id`, `title`, `is_required` |
| `applications` | A student's application to a program | `student_id`, `scholarship_id`, `status`, review fields |
| `application_requirements` | Requirement submission/review status | `application_id`, `requirement_id`, `file_path`, `status` |
| `announcements` | Admin posts visible to all users | `author_id`, `message`, timestamps |
| `announcement_reactions` | One like/heart per student and post | `announcement_id`, `user_id`, `reaction` |
| `help_requests` | Student support concerns and related requests | `student_id`, `source`, `subject`, `message`, `status` |
| `renewal_schedules` | Renewal date/deadline per school | `school_name`, `deadline_at`, `schedule_at` |

## Business rules

1. A profile belongs to exactly one authenticated account and has role `user` or `admin`.
2. A student may apply to many scholarships, but only once per scholarship.
3. A scholarship has many requirements; each requirement belongs to one scholarship.
4. A requirement submission belongs to one application and one requirement.
5. Students can read and manage only their own applications, submissions, reactions, and help requests.
6. Only an admin can manage scholarship programs, requirements, announcements, renewal schedules, or review decisions.
7. A school can have at most one renewal schedule record.
8. A user can make one reaction per announcement; changing it replaces the previous reaction.
9. A scholar roster status is `Active`, `Old scholar`, or `Non-active`; non-active records are excluded from active and new-scholar counts.
10. The dashboard Pending Review metric counts only pending, unarchived requests whose source is `help-center`.

## Normalization

The schema follows Third Normal Form (3NF). Each table holds one concept, non-key values depend on its primary key, and many-to-many relationships use junction tables. This prevents duplicate student, scholarship, requirement, and reaction information.

## Database Objects (Indexing, Functions, Transactions, Stored Procedures)

All database objects are defined in [supabase/schema.sql](schema.sql) and [supabase/migrations/20261203_indexing_functions_transactions_procedures.sql](migrations/20261203_indexing_functions_transactions_procedures.sql):

- **Indexes (19 explicit indexes)**: Foreign-key and query-filter indexes across `profiles`, `scholar_term_records`, `scholarships`, `requirements`, `applications`, `application_requirements`, `announcements`, `announcement_reactions`, `help_requests`, `renewal_documents`, and `notifications`.
- **Functions**:
  - Trigger & RLS functions: `handle_new_user()`, `is_admin()`, `guard_student_managed_fields()`, `guard_student_insert_fields()`, `set_updated_at()`, `sync_student_renewal_status()`.
  - Reporting/query functions: `get_term_roster_summary(p_academic_year, p_semester)`, `get_student_renewal_progress(p_student_id, p_academic_year, p_semester)`.
  - Transactional RPC wrappers (`rpc_*`): `rpc_review_application`, `rpc_review_renewal_document`, `rpc_reply_help_ticket`, `rpc_advance_academic_term`, `rpc_publish_announcement`, `rpc_submit_application`.
- **Stored Procedures (`CALL ...`)**:
  - `sp_review_application`, `sp_review_renewal_document`, `sp_reply_help_ticket`, `sp_advance_academic_term`, `sp_publish_announcement`, `sp_submit_application`.
- **Transactions**: Each `sp_*` procedure runs atomically inside a single PostgreSQL transaction (either standalone via `BEGIN; CALL public.sp_...(...); COMMIT;` or invoked through its `rpc_*` wrapper), rolling back all table changes if any step fails.
