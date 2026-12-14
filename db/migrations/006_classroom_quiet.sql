-- Additive; hosted application requires approval. Default preserves individual preferences.
create table classroom_presentation (
 classroom_id uuid primary key references classrooms(id) on delete cascade,
 quiet boolean not null default false,
 updated_by uuid references app_users(id),
 updated_at timestamptz not null default now()
);
alter table classroom_presentation enable row level security;
