-- Additive; hosted application requires approval. No seed curriculum or real student data.
create table lesson_templates (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references app_users(id),
 grade text not null check(grade in ('6th','7th','8th')), course text not null,
 week integer not null check(week between 1 and 9), lesson_number integer not null check(lesson_number>0),
 instructional_day integer not null check(instructional_day>0), title text not null,
 cfu_lesson_id uuid references cfu_lessons(id), body jsonb not null,
 version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table classroom_lessons (
 classroom_id uuid primary key references classrooms(id), template_id uuid references lesson_templates(id),
 mode text not null check(mode in ('automatic','customized','manual')), draft jsonb not null,
 published jsonb, published_source jsonb, version integer not null default 1, published_at timestamptz, updated_by uuid references app_users(id)
);
alter table lesson_templates enable row level security;
alter table classroom_lessons enable row level security;
do $$ begin if exists(select 1 from pg_roles where rolname='anon') then revoke all on lesson_templates,classroom_lessons from anon,authenticated; end if; end $$;
