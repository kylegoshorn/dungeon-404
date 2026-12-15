-- Sprint 18 · Quarterly Curriculum Engine. Additive only: new tables, no change to existing tables or rows.
-- Local preparation only; hosted application requires a separate explicit approval (CURRICULUM_WORKFLOW.md).
-- No curriculum, no lesson text and no student data is inserted here.

-- Every uploaded pacing-guide workbook, preserved byte-for-byte (base64), with its parsed preview and receipt.
create table curriculum_imports (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references app_users(id),
 filename text not null,
 byte_size integer not null check (byte_size > 0),
 sha256 text not null,
 original_b64 text not null,
 parsed jsonb not null,
 status text not null default 'previewed' check (status in ('previewed','applied','discarded')),
 receipt jsonb,
 created_at timestamptz not null default now(),
 applied_at timestamptz
);

-- The quarter calendar a workbook describes (start, end, days off) and its Standards Key, kept as data.
create table curriculum_quarters (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references app_users(id),
 name text not null,
 starts_on date not null,
 ends_on date not null,
 days_off jsonb not null default '[]'::jsonb,
 standards_key jsonb not null default '[]'::jsonb,
 import_id uuid references curriculum_imports(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (starts_on <= ends_on)
);

-- Reusable curriculum: one row per pacing-guide row, with a stable key that never depends on date, day number,
-- title or spreadsheet row. Reused across quarters; responses and grades are never copied.
create table curriculum_items (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references app_users(id),
 curriculum_key text not null,
 grade text not null check (grade in ('6th','7th','8th')),
 sequence integer not null check (sequence > 0),
 kind text not null check (kind in ('lesson','makeup','boss','project','flex','activity')),
 day_number integer check (day_number > 0),
 planned_date date,
 title text not null,
 opening_mode text not null check (opening_mode in ('written-required','written-optional','typing','other','none')),
 content jsonb not null,
 template_id uuid references lesson_templates(id),
 source jsonb not null default '{}'::jsonb,
 version integer not null default 1,
 retired_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (owner_id, curriculum_key)
);
create index curriculum_items_grade on curriculum_items(owner_id, grade, sequence);

-- Every earlier version of a curriculum item (re-imports never overwrite silently).
create table curriculum_item_versions (
 item_id uuid not null references curriculum_items(id),
 version integer not null,
 title text not null,
 content jsonb not null,
 import_id uuid references curriculum_imports(id),
 created_at timestamptz not null default now(),
 primary key (item_id, version)
);

-- Independent pacing per class period.
create table pacing_plans (
 classroom_id uuid primary key references classrooms(id),
 quarter_id uuid not null references curriculum_quarters(id),
 extra_days_off jsonb not null default '[]'::jsonb,
 version integer not null default 1,
 created_by uuid not null references app_users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table pacing_entries (
 id uuid primary key default gen_random_uuid(),
 classroom_id uuid not null references pacing_plans(classroom_id),
 item_id uuid references curriculum_items(id),
 kind text not null check (kind in ('lesson','makeup','boss','project','flex','activity','review')),
 origin text not null default 'curriculum' check (origin in ('curriculum','inserted','repeat')),
 label text not null default '',
 position integer not null,
 planned_date date,
 same_day boolean not null default false,
 status text not null default 'planned' check (status in ('planned','completed','skipped')),
 completed_on date,
 completed_by uuid references app_users(id),
 published_at timestamptz,
 bell_session_id uuid references bell_sessions(id),
 note text not null default '',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index pacing_entries_order on pacing_entries(classroom_id, position);

-- Teacher-reviewed connections from a curriculum item to existing resources. Nothing is created automatically.
create table curriculum_links (
 id uuid primary key default gen_random_uuid(),
 item_id uuid not null references curriculum_items(id),
 kind text not null check (kind in ('cfu','project','mini-challenge','quiz','boss','canvas','code-org','slides','resource')),
 cfu_lesson_id uuid references cfu_lessons(id),
 url text,
 label text not null,
 created_by uuid not null references app_users(id),
 created_at timestamptz not null default now(),
 check (url is null or url ~ '^https://')
);

alter table curriculum_imports enable row level security;
alter table curriculum_quarters enable row level security;
alter table curriculum_items enable row level security;
alter table curriculum_item_versions enable row level security;
alter table pacing_plans enable row level security;
alter table pacing_entries enable row level security;
alter table curriculum_links enable row level security;
do $$ begin if exists(select 1 from pg_roles where rolname='anon') then
 revoke all on curriculum_imports,curriculum_quarters,curriculum_items,curriculum_item_versions,pacing_plans,pacing_entries,curriculum_links from anon,authenticated;
end if; end $$;
