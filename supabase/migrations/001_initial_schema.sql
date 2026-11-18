-- Dynamic Skill-Cast initial schema
-- Run this whole file in Supabase SQL Editor after adding the project's environment values locally.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'student' check (role in ('student','recruiter','college')),
  account_status text not null default 'approved' check (account_status in ('approved','pending','rejected')),
  is_profile_public boolean not null default false,
  headline text,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Contact details are stored separately so public recruiter profiles never expose email addresses.
create table if not exists public.profile_contacts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  email text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.github_connections (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  github_user_id bigint,
  github_user_login text not null,
  user_token_encrypted text not null,
  user_refresh_token_encrypted text,
  user_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  installation_id bigint,
  installation_account_login text,
  updated_at timestamptz not null default now()
);

create table if not exists public.repository_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  github_repo_id bigint not null,
  repo_full_name text not null,
  repo_url text not null,
  repository_private boolean not null default false,
  primary_language text,
  summary text not null,
  readiness_score integer not null check (readiness_score between 0 and 100),
  skills jsonb not null default '[]'::jsonb,
  analysis jsonb not null default '{}'::jsonb,
  evidence_summary jsonb not null default '{}'::jsonb,
  gemini_consent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique(user_id, github_repo_id)
);

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  recruiter_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text not null,
  required_skills text[] not null default '{}',
  location text,
  employment_type text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.institutions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles(id) on delete cascade,
  name text not null,
  invite_code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.institution_members (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  student_id uuid not null unique references public.profiles(id) on delete cascade,
  batch_year integer check (batch_year between 2000 and 2100),
  consented_at timestamptz not null default now(),
  joined_at timestamptz not null default now()
);

create table if not exists public.job_matches (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  recruiter_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  match_score integer not null check (match_score between 0 and 100),
  matched_skills text[] not null default '{}',
  skill_gaps text[] not null default '{}',
  rationale text not null,
  evidence_notes text[] not null default '{}',
  created_at timestamptz not null default now(),
  unique(job_id, student_id)
);

create table if not exists public.shortlists (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  recruiter_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'saved' check (status in ('saved','contacted','rejected')),
  created_at timestamptz not null default now(),
  unique(job_id, student_id)
);

create index if not exists repository_analyses_user_created_idx on public.repository_analyses(user_id, created_at desc);
create index if not exists repository_analyses_readiness_idx on public.repository_analyses(readiness_score desc);
create index if not exists jobs_recruiter_created_idx on public.jobs(recruiter_id, created_at desc);
create index if not exists institution_members_institution_idx on public.institution_members(institution_id);
create index if not exists job_matches_recruiter_job_idx on public.job_matches(recruiter_id, job_id);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
declare requested_role text; requested_name text;
begin
  requested_role := coalesce(new.raw_user_meta_data->>'role','student');
  if requested_role not in ('student','recruiter','college') then requested_role := 'student'; end if;
  requested_name := coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'),''), split_part(coalesce(new.email,''),'@',1));
  insert into public.profiles(id,full_name,role,account_status)
  values(new.id, requested_name, requested_role, case when requested_role='student' then 'approved' else 'pending' end)
  on conflict(id) do nothing;
  insert into public.profile_contacts(user_id,email)
  values(new.id, coalesce(new.email,''))
  on conflict(user_id) do update set email=excluded.email, updated_at=now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_dsc on auth.users;
create trigger on_auth_user_created_dsc after insert on auth.users for each row execute procedure public.handle_new_user();

create or replace function public.sync_user_email_dsc()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.email is distinct from old.email then
    update public.profile_contacts set email=coalesce(new.email,''), updated_at=now() where user_id=new.id;
  end if;
  return new;
end;
$$;
drop trigger if exists on_auth_user_email_updated_dsc on auth.users;
create trigger on_auth_user_email_updated_dsc after update of email on auth.users for each row execute procedure public.sync_user_email_dsc();

create or replace function public.dsc_is_approved(required_role text default null)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles p where p.id=auth.uid() and p.account_status='approved' and (required_role is null or p.role=required_role)); $$;

-- Security-definer helpers avoid circular RLS policy references between memberships and institutions.
create or replace function public.dsc_student_belongs_to_owner(target_student uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.institution_members m join public.institutions i on i.id=m.institution_id where m.student_id=target_student and i.owner_id=auth.uid()); $$;

create or replace function public.dsc_is_institution_member(target_institution uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.institution_members m where m.institution_id=target_institution and m.student_id=auth.uid()); $$;

create or replace function public.dsc_owns_institution(target_institution uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.institutions i where i.id=target_institution and i.owner_id=auth.uid()); $$;

alter table public.profiles enable row level security;
alter table public.profile_contacts enable row level security;
alter table public.github_connections enable row level security;
alter table public.repository_analyses enable row level security;
alter table public.jobs enable row level security;
alter table public.institutions enable row level security;
alter table public.institution_members enable row level security;
alter table public.shortlists enable row level security;
alter table public.job_matches enable row level security;

-- Explicit grants: clients get only the table operations that have matching RLS policies.
revoke insert, delete on public.profiles from anon, authenticated;
revoke update on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update(full_name,headline,is_profile_public) on public.profiles to authenticated;
revoke insert, update, delete on public.repository_analyses from anon, authenticated;
grant select on public.repository_analyses to authenticated;
grant select, insert, update, delete on public.jobs to authenticated;
revoke insert, update, delete on public.institutions, public.institution_members from anon, authenticated;
grant select on public.institutions, public.institution_members to authenticated;
revoke insert, update, delete on public.job_matches from anon, authenticated;
grant select on public.job_matches to authenticated;
revoke update, delete on public.shortlists from anon, authenticated;
grant select, insert on public.shortlists to authenticated;
revoke all on public.profile_contacts from anon, authenticated;

-- Profiles: users can see/update their own basic profile; approved recruiters can see public student profiles.
drop policy if exists profiles_read_self_or_public_student on public.profiles;
create policy profiles_read_self_or_public_student on public.profiles for select to authenticated using (
  id=auth.uid() or (role='student' and account_status='approved' and is_profile_public and public.dsc_is_approved('recruiter')) or (public.dsc_is_approved('college') and public.dsc_student_belongs_to_owner(id))
);
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
revoke update on public.profiles from authenticated;
grant update(full_name,headline,is_profile_public) on public.profiles to authenticated;

-- Sensitive GitHub tokens are accessible only through server-side privileged code.
drop policy if exists github_connections_read_self on public.github_connections;
revoke all on public.github_connections from anon, authenticated;
grant all privileges on public.profiles, public.profile_contacts, public.github_connections, public.repository_analyses, public.jobs, public.institutions, public.institution_members, public.job_matches, public.shortlists to service_role;

-- Assessments are readable by their owner, approved recruiters (public profiles), or the owning institution.
drop policy if exists analyses_read_owner_or_recruiter on public.repository_analyses;
create policy analyses_read_owner_or_recruiter on public.repository_analyses for select to authenticated using (
  user_id=auth.uid() or (
    public.dsc_is_approved('recruiter') and exists(select 1 from public.profiles p where p.id=user_id and p.role='student' and p.is_profile_public and p.account_status='approved')
  ) or (public.dsc_is_approved('college') and public.dsc_student_belongs_to_owner(user_id))
);
revoke insert, update, delete on public.repository_analyses from anon, authenticated;
grant select on public.repository_analyses to authenticated;

-- Recruiters manage only their own openings; approved students and recruiters may read active openings.
drop policy if exists jobs_read_active on public.jobs;
create policy jobs_read_active on public.jobs for select to authenticated using((is_active=true and public.dsc_is_approved()) or recruiter_id=auth.uid());
drop policy if exists jobs_insert_recruiter on public.jobs;
create policy jobs_insert_recruiter on public.jobs for insert to authenticated with check(recruiter_id=auth.uid() and public.dsc_is_approved('recruiter'));
drop policy if exists jobs_update_owner on public.jobs;
create policy jobs_update_owner on public.jobs for update to authenticated using(recruiter_id=auth.uid() and public.dsc_is_approved('recruiter')) with check(recruiter_id=auth.uid() and public.dsc_is_approved('recruiter'));
drop policy if exists jobs_delete_owner on public.jobs;
create policy jobs_delete_owner on public.jobs for delete to authenticated using(recruiter_id=auth.uid() and public.dsc_is_approved('recruiter'));

-- Institution owners see their workspace. Students join through a server-side invite-code endpoint.
drop policy if exists institutions_owner_read on public.institutions;
create policy institutions_owner_read on public.institutions for select to authenticated using(owner_id=auth.uid() or public.dsc_is_institution_member(id));
revoke insert, update, delete on public.institutions from anon, authenticated;
grant select on public.institutions to authenticated;

drop policy if exists members_owner_or_student_read on public.institution_members;
create policy members_owner_or_student_read on public.institution_members for select to authenticated using(student_id=auth.uid() or (public.dsc_is_approved('college') and public.dsc_owns_institution(institution_id)));
revoke insert, update, delete on public.institution_members from anon, authenticated;
grant select on public.institution_members to authenticated;

-- Recruiters manage their shortlists; a shortlist can only reference an active owned job.
drop policy if exists job_matches_recruiter_read on public.job_matches;
create policy job_matches_recruiter_read on public.job_matches for select to authenticated using(recruiter_id=auth.uid());
revoke insert, update, delete on public.job_matches from anon, authenticated;
grant select on public.job_matches to authenticated;

drop policy if exists shortlists_recruiter_read on public.shortlists;
create policy shortlists_recruiter_read on public.shortlists for select to authenticated using(recruiter_id=auth.uid());
drop policy if exists shortlists_recruiter_insert on public.shortlists;
create policy shortlists_recruiter_insert on public.shortlists for insert to authenticated with check(recruiter_id=auth.uid() and public.dsc_is_approved('recruiter') and exists(select 1 from public.jobs j where j.id=job_id and j.recruiter_id=auth.uid()));

revoke execute on function public.dsc_is_approved(text) from public, anon;
revoke execute on function public.dsc_student_belongs_to_owner(uuid) from public, anon;
revoke execute on function public.dsc_is_institution_member(uuid) from public, anon;
revoke execute on function public.dsc_owns_institution(uuid) from public, anon;
grant execute on function public.dsc_is_approved(text) to authenticated;
grant execute on function public.dsc_student_belongs_to_owner(uuid) to authenticated;
grant execute on function public.dsc_is_institution_member(uuid) to authenticated;
grant execute on function public.dsc_owns_institution(uuid) to authenticated;

-- Backfill users that were created in Supabase Auth before this migration was installed.
-- This is important for first-time setup when an admin creates the initial account manually.
insert into public.profiles (id, full_name, role, account_status)
select
  u.id,
  coalesce(nullif(trim(u.raw_user_meta_data->>'full_name'), ''), split_part(coalesce(u.email, ''), '@', 1)),
  r.role,
  case when r.role = 'student' then 'approved' else 'pending' end
from auth.users u
cross join lateral (
  select case
    when coalesce(u.raw_user_meta_data->>'role', 'student') in ('student', 'recruiter', 'college')
      then coalesce(u.raw_user_meta_data->>'role', 'student')
    else 'student'
  end as role
) r
on conflict (id) do nothing;

insert into public.profile_contacts (user_id, email)
select u.id, coalesce(u.email, '')
from auth.users u
on conflict (user_id) do update
set email = excluded.email, updated_at = now();
