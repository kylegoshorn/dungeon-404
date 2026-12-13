-- Dungeon 404: The Classroom Crawl — core schema.
-- Independent of OASIS. All access happens through the server; the browser never queries tables directly.
-- Every table has row level security enabled and no policies for anon/authenticated roles (deny by default).

create table settings (
  id smallint primary key default 1 check (id = 1),
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  updated_at timestamptz not null default now()
);

create table app_users (
  id uuid primary key default gen_random_uuid(),
  role text not null check (role in ('admin','teacher','student')),
  username text not null check (username ~ '^[A-Za-z0-9_.-]{3,32}$'),
  display_name text not null check (char_length(display_name) between 1 and 80),
  password_hash text,
  is_demo boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index app_users_username_ci on app_users (lower(username));

create table sessions (
  token_hash text primary key,
  user_id uuid not null references app_users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index sessions_user on sessions(user_id);

create table login_attempts (
  id bigint generated always as identity primary key,
  bucket text not null,
  attempted_at timestamptz not null default now()
);
create index login_attempts_bucket on login_attempts(bucket, attempted_at desc);

create table seasons (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  theme text not null default '' check (char_length(theme) <= 400),
  starts_on date,
  ends_on date,
  status text not null default 'draft' check (status in ('draft','active','archived')),
  carryover jsonb not null default '{"identity":true,"collection":true,"xp":false}'::jsonb,
  created_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index seasons_one_active on seasons ((status)) where status = 'active';

create table classrooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 60),
  grade text not null check (grade in ('6th','7th','8th')),
  period text not null check (period ~ '^[0-9A-Za-z]{1,4}$'),
  campaign_grade text not null check (campaign_grade in ('6th','7th','8th')),
  teacher_id uuid not null references app_users(id) on delete cascade,
  rankings_enabled boolean not null default false,
  celebrations_enabled boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Game content library: races, classes, items, companions, titles, frames, backgrounds,
-- achievements, floors, bosses, events, boxes, announcements, ads. One flexible table so the
-- Content Studio can expand the universe without schema changes.
create table content (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  kind text not null check (kind in ('race','class','item','companion','title','frame','background','color','achievement','floor','boss','event','box','announcement','ad','department')),
  name text not null check (char_length(name) between 1 and 90),
  rarity text check (rarity in ('common','uncommon','rare','epic','legendary','mythic')),
  slot text check (slot in ('headwear','accessory','tool','artifact')),
  description text not null default '' check (char_length(description) <= 600),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  status text not null default 'draft' check (status in ('draft','review','approved','published','retired')),
  origin text not null default 'library' check (origin in ('library','template','ai','teacher')),
  grades text[] not null default '{6th,7th,8th}',
  season_id uuid references seasons(id) on delete set null,
  sort_order integer not null default 0,
  created_by uuid references app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  check (kind <> 'item' or slot is not null)
);
create index content_kind_status on content(kind, status, sort_order);

create table students (
  user_id uuid primary key references app_users(id) on delete cascade,
  classroom_id uuid not null references classrooms(id) on delete restrict,
  real_name text not null check (char_length(btrim(real_name)) between 2 and 80),
  crawler_name text not null check (crawler_name ~ '^[A-Za-z0-9_-]{3,20}$'),
  xp integer not null default 0 check (xp >= 0),
  lifetime_xp integer not null default 0 check (lifetime_xp >= 0),
  level integer not null default 1 check (level between 1 and 100),
  copper_key boolean not null default false,
  jade_key boolean not null default false,
  crystal_key boolean not null default false,
  salvage integer not null default 0 check (salvage >= 0),
  race_id text references content(id) on delete set null,
  class_id text references content(id) on delete set null,
  palette text not null default 'violet' check (palette ~ '^[a-z-]{2,24}$'),
  equipped jsonb not null default '{}'::jsonb check (jsonb_typeof(equipped) = 'object'),
  identity_changed_at timestamptz,
  current_floor integer not null default 1 check (current_floor between 1 and 99),
  prefs jsonb not null default '{}'::jsonb check (jsonb_typeof(prefs) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index students_crawler_name_ci on students(lower(crawler_name));
create index students_classroom on students(classroom_id);

create table inventory (
  student_id uuid not null references students(user_id) on delete cascade,
  content_id text not null references content(id) on delete cascade,
  quantity integer not null default 1 check (quantity >= 1),
  source text not null default 'loot' check (char_length(source) between 1 and 60),
  first_acquired_at timestamptz not null default now(),
  primary key (student_id, content_id)
);

create table loot_boxes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(user_id) on delete cascade,
  box_id text not null references content(id),
  source text not null check (char_length(source) between 1 and 80),
  source_ref text not null check (char_length(source_ref) between 1 and 120),
  granted_at timestamptz not null default now(),
  opened_at timestamptz,
  result_content_id text references content(id) on delete set null,
  result_rarity text,
  was_duplicate boolean,
  salvage_gained integer not null default 0,
  unique (student_id, source_ref)
);
create index loot_boxes_unopened on loot_boxes(student_id) where opened_at is null;

create table xp_events (
  id bigint generated always as identity primary key,
  student_id uuid not null references students(user_id) on delete cascade,
  delta integer not null check (delta between -500 and 500 and delta <> 0),
  resulting_xp integer not null check (resulting_xp >= 0),
  reason text check (char_length(reason) <= 200),
  category text not null default 'classroom' check (char_length(category) between 1 and 40),
  actor_id uuid references app_users(id) on delete set null,
  request_id uuid unique,
  reverses_id bigint references xp_events(id),
  undone_at timestamptz,
  created_at timestamptz not null default now()
);
create index xp_events_student on xp_events(student_id, created_at desc);
create index xp_events_actor on xp_events(actor_id, created_at desc);

create table achievements_earned (
  student_id uuid not null references students(user_id) on delete cascade,
  achievement_id text not null references content(id) on delete cascade,
  awarded_by uuid references app_users(id) on delete set null,
  note text check (char_length(note) <= 200),
  earned_at timestamptz not null default now(),
  primary key (student_id, achievement_id)
);

create table announcements (
  id bigint generated always as identity primary key,
  student_id uuid references students(user_id) on delete cascade,
  classroom_id uuid references classrooms(id) on delete cascade,
  kind text not null check (char_length(kind) between 1 and 40),
  headline text not null check (char_length(headline) between 1 and 140),
  body text not null default '' check (char_length(body) <= 600),
  expression text not null default 'smug' check (char_length(expression) <= 20),
  payload jsonb not null default '{}'::jsonb,
  is_public boolean not null default false,
  seen_at timestamptz,
  created_at timestamptz not null default now()
);
create index announcements_student on announcements(student_id, created_at desc);
create index announcements_public on announcements(classroom_id, created_at desc) where is_public;

create table objectives (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references seasons(id) on delete cascade,
  grade text not null check (grade in ('6th','7th','8th')),
  floor_number integer not null check (floor_number between 1 and 99),
  title text not null check (char_length(title) between 2 and 120),
  category text not null check (category in ('Project','Mini-challenge','Quiz','Bell work','Typing practice','Participation','Other')),
  game_label text not null default '' check (char_length(game_label) <= 80),
  description text not null default '' check (char_length(description) <= 600),
  due_on date,
  optional boolean not null default false,
  boss_id text references content(id) on delete set null,
  created_at timestamptz not null default now()
);
create index objectives_campaign on objectives(season_id, grade, floor_number);

create table objective_progress (
  objective_id uuid not null references objectives(id) on delete cascade,
  student_id uuid not null references students(user_id) on delete cascade,
  status text not null check (status in ('complete','excused')),
  verified_by uuid references app_users(id) on delete set null,
  verified_at timestamptz not null default now(),
  primary key (objective_id, student_id)
);

create table floor_states (
  season_id uuid not null references seasons(id) on delete cascade,
  grade text not null check (grade in ('6th','7th','8th')),
  floor_number integer not null check (floor_number between 1 and 99),
  floor_id text not null references content(id),
  boss_id text references content(id) on delete set null,
  released boolean not null default false,
  released_at timestamptz,
  boss_defeated_at timestamptz,
  primary key (season_id, grade, floor_number)
);

create table classroom_events (
  id uuid primary key default gen_random_uuid(),
  template_id text references content(id) on delete set null,
  name text not null check (char_length(name) between 2 and 90),
  announcement text not null default '' check (char_length(announcement) <= 600),
  art text not null default 'event-generic' check (char_length(art) <= 60),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  classroom_ids uuid[] not null default '{}',
  objective text not null default '' check (char_length(objective) <= 300),
  mode text not null default 'collective' check (mode in ('individual','collective')),
  goal integer not null default 10 check (goal between 1 and 10000),
  progress integer not null default 0 check (progress >= 0),
  reward_content_id text references content(id) on delete set null,
  status text not null default 'active' check (status in ('scheduled','active','completed','cancelled')),
  created_by uuid references app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table event_participants (
  event_id uuid not null references classroom_events(id) on delete cascade,
  student_id uuid not null references students(user_id) on delete cascade,
  contributions integer not null default 0 check (contributions >= 0),
  rewarded_at timestamptz,
  primary key (event_id, student_id)
);

-- Project assistance tracker. Private: never shown to other students or on the projector.
create table project_help (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(user_id) on delete cascade,
  objective_id uuid not null references objectives(id) on delete cascade,
  actor_id uuid references app_users(id) on delete set null,
  exempt boolean not null default false,
  note text not null default '' check (char_length(note) <= 200),
  request_id uuid unique,
  created_at timestamptz not null default now(),
  undone_at timestamptz
);
create index project_help_lookup on project_help(objective_id, student_id) where undone_at is null;

create table help_overrides (
  student_id uuid not null references students(user_id) on delete cascade,
  objective_id uuid not null references objectives(id) on delete cascade,
  deduction_override integer check (deduction_override between 0 and 100),
  exempt_all boolean not null default false,
  note text not null default '' check (char_length(note) <= 200),
  updated_by uuid references app_users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (student_id, objective_id)
);

create table seating_charts (
  classroom_id uuid primary key references classrooms(id) on delete cascade,
  row_count integer not null check (row_count between 2 and 12),
  col_count integer not null check (col_count between 2 and 12),
  cells jsonb not null check (jsonb_typeof(cells) = 'array'),
  version integer not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  check (row_count * col_count <= 144 and jsonb_array_length(cells) = row_count * col_count)
);

create table audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references app_users(id) on delete set null,
  action text not null check (char_length(action) between 1 and 80),
  entity_type text,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_date on audit_log(created_at desc);

create table ai_usage (
  id bigint generated always as identity primary key,
  actor_id uuid references app_users(id) on delete set null,
  purpose text not null check (char_length(purpose) <= 60),
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  created_at timestamptz not null default now()
);

-- Deny-by-default for Supabase's Data API roles. These roles only exist on Supabase;
-- the block is skipped on plain Postgres / the embedded local database.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename <> 'schema_migrations' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on all tables in schema public from anon, authenticated';
    execute 'revoke all on all sequences in schema public from anon, authenticated';
    execute 'alter default privileges in schema public revoke all on tables from anon, authenticated';
  end if;
end $$;
