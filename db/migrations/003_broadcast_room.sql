-- The Broadcast Room: Dungeon 404's port of the OASIS Friday Throwback / Music Time Capsule
-- (kylegoshorn/theoasis supabase/migrations/20261002_friday_throwback.sql, teacher/music-reviews,
-- my-oasis rating form). OASIS rules kept:
--   * one song open for voting per season; opening another song closes the previous one;
--   * one 1–5 rating per student per song, final once submitted; optional comment ≤ 200 chars;
--   * comments are private to teachers (never shown to students, the projector or other students);
--   * only active students vote, and only on the current season's open song;
--   * starting a new season closes any open song; every song stays in the archive;
--   * no XP is awarded for music ratings (policy; nothing here touches xp_events).
-- Additions requested for Dungeon 404: draft/published states, class and grade statistics,
-- private review management (reviewed / hidden), and optional moderated song suggestions.
-- Additive only: no existing table is changed.

create table broadcast_songs (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references seasons(id),
  week_number smallint not null check (week_number between 1 and 60),
  song_title text not null check (char_length(btrim(song_title)) between 1 and 140),
  artist text not null check (char_length(btrim(artist)) between 1 and 140),
  release_year smallint check (release_year between 1900 and 2100),
  video_url text check (video_url is null or (char_length(video_url) <= 500 and video_url ~ '^https?://')),
  -- draft: teacher only; published: students see it, voting not open; open: voting; closed: archive.
  status text not null default 'draft' check (status in ('draft','published','open','closed')),
  created_by uuid references app_users(id) on delete set null,
  suggestion_id uuid,
  published_at timestamptz,
  opened_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create unique index broadcast_one_open_per_season on broadcast_songs(season_id) where status = 'open';
create index broadcast_songs_archive on broadcast_songs(season_id, created_at desc);

create table broadcast_ratings (
  song_id uuid not null references broadcast_songs(id) on delete cascade,
  student_id uuid not null references students(user_id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 200),
  -- Snapshot of the student's class at voting time, so statistics stay stable if they move classes.
  classroom_id uuid not null references classrooms(id) on delete cascade,
  grade text not null check (grade in ('6th','7th','8th')),
  -- Private teacher review management. Hidden reviews still count in the averages (the vote is real);
  -- they are only removed from the default review list.
  review_status text not null default 'new' check (review_status in ('new','reviewed','hidden')),
  submitted_at timestamptz not null default clock_timestamp(),
  primary key (song_id, student_id)
);
create index broadcast_ratings_song on broadcast_ratings(song_id, submitted_at desc);
create index broadcast_ratings_class on broadcast_ratings(classroom_id);

-- Optional, off by default (settings.config.broadcastSuggestions). Moderated: nothing a student types
-- is shown to anyone but teachers; an approved suggestion becomes a teacher-owned draft song.
create table broadcast_suggestions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(user_id) on delete cascade,
  song_title text not null check (char_length(btrim(song_title)) between 1 and 140),
  artist text not null check (char_length(btrim(artist)) between 1 and 140),
  note text not null default '' check (char_length(note) <= 200),
  status text not null default 'pending' check (status in ('pending','approved','declined')),
  reviewed_by uuid references app_users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);
create index broadcast_suggestions_queue on broadcast_suggestions(status, created_at);
create index broadcast_suggestions_student on broadcast_suggestions(student_id, status);
alter table broadcast_songs add constraint broadcast_songs_suggestion foreign key (suggestion_id) references broadcast_suggestions(id) on delete set null;

alter table broadcast_songs enable row level security;
alter table broadcast_ratings enable row level security;
alter table broadcast_suggestions enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on broadcast_songs, broadcast_ratings, broadcast_suggestions from anon, authenticated';
  end if;
end $$;
