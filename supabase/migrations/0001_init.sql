-- ACADEMIA AI v0.1 — private research workspace schema
-- Run once in Supabase Dashboard > SQL Editor.

create extension if not exists pgcrypto;

create table public.research_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  description text,
  field text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.saved_papers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.research_projects(id) on delete set null,
  paper_key text not null check (char_length(paper_key) between 1 and 400),
  title text not null,
  authors text[] not null default '{}',
  year integer,
  venue text,
  doi text,
  abstract text,
  url text,
  pdf_url text,
  citation_count integer,
  sources text[] not null default '{}',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, paper_key)
);

create table public.project_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references public.research_projects(id) on delete cascade,
  title text not null default 'یادداشت پژوهشی',
  content text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index research_projects_user_created_idx on public.research_projects(user_id, created_at desc);
create index saved_papers_user_created_idx on public.saved_papers(user_id, created_at desc);
create index saved_papers_project_idx on public.saved_papers(project_id);
create index project_notes_project_idx on public.project_notes(project_id, updated_at desc);

alter table public.research_projects enable row level security;
alter table public.saved_papers enable row level security;
alter table public.project_notes enable row level security;

create policy "Users manage their own research projects"
on public.research_projects for all to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users manage their own saved papers"
on public.saved_papers for all to authenticated
using (auth.uid() = user_id)
with check (
  auth.uid() = user_id
  and (
    project_id is null
    or exists (
      select 1 from public.research_projects p
      where p.id = project_id and p.user_id = auth.uid()
    )
  )
);

create policy "Users manage their own project notes"
on public.project_notes for all to authenticated
using (auth.uid() = user_id)
with check (
  auth.uid() = user_id
  and exists (
    select 1 from public.research_projects p
    where p.id = project_id and p.user_id = auth.uid()
  )
);

-- Keep project ownership checks explicit; no anonymous read/write policy is created.
