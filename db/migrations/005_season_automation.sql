-- Additive. Apply to hosted Dungeon 404 only after explicit approval.
create table season_calendars (
  season_id uuid not null references seasons(id),
  grade text not null check(grade in ('6th','7th','8th')),
  config jsonb not null,
  updated_by uuid references app_users(id),
  updated_at timestamptz not null default now(),
  primary key(season_id,grade)
);
create table season_deliveries (
  season_id uuid not null references seasons(id),
  grade text not null,
  event_key text not null,
  detail jsonb not null default '{}',
  delivered_at timestamptz not null default now(),
  primary key(season_id,grade,event_key),
  foreign key(season_id,grade) references season_calendars(season_id,grade)
);
alter table season_calendars enable row level security;
alter table season_deliveries enable row level security;
