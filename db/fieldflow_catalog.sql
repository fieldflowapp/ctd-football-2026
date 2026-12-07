-- Additive integration: does not move or change any match, school or athlete.
begin;

create table public.fieldflow_tournament_catalog (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  sport text not null check (sport in ('rugby','volleyball','hockey','football')),
  edition_year integer not null check (edition_year between 2000 and 2200),
  organizer text not null,
  venue text,
  starts_on date,
  ends_on date,
  status text not null default 'available' check (status in ('upcoming','live','finished','available')),
  logo_url text,
  public_url text not null check (public_url like 'https://fieldflowapp.github.io/%' or public_url like 'https://script.google.com/%'),
  admin_url text check (admin_url is null or admin_url like 'https://fieldflowapp.github.io/%'),
  access_kind text not null check (access_kind in ('standard','absch_football','cda_rugby','archive')),
  source_tournament_id uuid references public.tournaments(id),
  published boolean not null default false,
  published_at timestamptz not null default clock_timestamp(),
  created_at timestamptz not null default clock_timestamp(),
  check (ends_on is null or starts_on is null or ends_on >= starts_on),
  check ((access_kind = 'standard') = (source_tournament_id is not null)),
  check (access_kind <> 'archive' or admin_url is null)
);
create index fieldflow_catalog_publication on public.fieldflow_tournament_catalog(published_at desc,slug) where published;
alter table public.fieldflow_tournament_catalog enable row level security;
revoke all on public.fieldflow_tournament_catalog from public,anon,authenticated;
grant select on public.fieldflow_tournament_catalog to anon,authenticated;
grant insert,update,delete on public.fieldflow_tournament_catalog to authenticated;
create policy published_catalog on public.fieldflow_tournament_catalog
  for select to anon,authenticated using (published);
create policy assigned_catalog on public.fieldflow_tournament_catalog
  for select to authenticated using (
    (access_kind='standard' and exists(select 1 from public.tournament_admins a where a.tournament_id=source_tournament_id and a.user_id=(select auth.uid())))
    or (access_kind='absch_football' and (select public.absch_football_my_role()) is not null)
    or (access_kind='cda_rugby' and exists(select 1 from public.cda_2026_editors e where e.user_id=(select auth.uid())))
  );
create policy owner_catalog on public.fieldflow_tournament_catalog
  for all to authenticated using ((select public.is_super_admin()))
  with check ((select public.is_super_admin()));

-- SECURITY INVOKER keeps the original membership RLS in force.
-- Existing editors are recognized; this view never grants new editing rights.
create view public.fieldflow_my_tournaments with (security_invoker = true) as
select c.*, permissions.role
from public.fieldflow_tournament_catalog c
cross join lateral (
  select case c.access_kind
    when 'standard' then coalesce(
      case when (select public.is_super_admin()) then 'super_admin' end,
      (select a.role from public.tournament_admins a
        where a.tournament_id=c.source_tournament_id and a.user_id=(select auth.uid()))
    )
    when 'absch_football' then (select public.absch_football_my_role())
    when 'cda_rugby' then case when exists (
      select 1 from public.cda_2026_editors e where e.user_id=(select auth.uid())
    ) then 'admin' end
    else null
  end as role
) permissions
where (select auth.uid()) is not null and permissions.role is not null and c.admin_url is not null;
revoke all on public.fieldflow_my_tournaments from public,anon,authenticated;
grant select on public.fieldflow_my_tournaments to authenticated;

-- Import already-public events, oldest sources first. Publication time is the
-- time of incorporation into this catalogue, separate from the event date.
insert into public.fieldflow_tournament_catalog
 (slug,name,sport,edition_year,organizer,status,public_url,access_kind,published)
values
 ('intercolour-hockey-2026','Intercolour Hockey 2026','hockey',2026,'Craighouse School','finished',
 'https://script.google.com/a/macros/craighouse.cl/s/AKfycbzvo9lzzqK9x1Ch4e0Z6lNllgvhuMs0kKbWb2gLnIsk699-Nn2WpQ7K6A5kyIiiWhQ/exec','archive',true),
 ('intercolour-rugby-2026','Intercolour Rugby 2026','rugby',2026,'Craighouse School','finished',
 'https://script.google.com/a/macros/craighouse.cl/s/AKfycbxTXpZnoLpYN0soQdA-r0Wm7o-51A8CFVBBiFC7ZFuOLSnpbbUkbUCAxjYRbEyGUqpIKw/exec','archive',true);

insert into public.fieldflow_tournament_catalog
 (slug,name,sport,edition_year,organizer,venue,starts_on,ends_on,status,public_url,admin_url,access_kind,source_tournament_id,published)
select slug,name,'football',year,'Craighouse School','Craighouse School','2026-09-26','2026-09-26','finished',
 'https://fieldflowapp.github.io/ctd-football-2026/',
 'https://fieldflowapp.github.io/ctd-football-2026/admin/','standard',id,true
from public.tournaments where slug='ctd-football-2026';

insert into public.fieldflow_tournament_catalog
 (slug,name,sport,edition_year,organizer,venue,starts_on,ends_on,status,public_url,admin_url,access_kind,source_tournament_id,published)
select slug,name,'volleyball',year,'Craighouse School','Craighouse School Gym','2026-09-26','2026-09-26','finished',
 'https://fieldflowapp.github.io/ctd-football-2026/volleyball/',
 'https://fieldflowapp.github.io/ctd-football-2026/volleyball/admin/','standard',id,true
from public.tournaments where slug='ctd-volleyball-2026';

insert into public.fieldflow_tournament_catalog
 (slug,name,sport,edition_year,organizer,venue,status,public_url,admin_url,access_kind,published)
values
 ('absch-football-2026','ABSCH Football Y7 & Junior 2026','football',2026,'Craighouse School','Craighouse School','finished',
 'https://fieldflowapp.github.io/ctd-football-2026/absch-football-2026/',
 'https://fieldflowapp.github.io/ctd-football-2026/absch-football-2026-admin/','absch_football',true),
 ('cda-intergeneraciones-2026','CDA Intergeneraciones 2026','rugby',2026,'Club Deportivo Alumni','Club Deportivo Alumni','available',
 'https://fieldflowapp.github.io/rugbytournaments/cda-intergeneraciones/',
 'https://fieldflowapp.github.io/rugbytournaments/cda-intergeneraciones/admin.html','cda_rugby',true);

update public.fieldflow_tournament_catalog
set logo_url='https://qhsvvlcgwdmxxappplzh.supabase.co/storage/v1/object/public/logos/schools/craighouse-school.jpg'
where organizer='Craighouse School';
update public.fieldflow_tournament_catalog
set logo_url='https://fieldflowapp.github.io/ctd-football-2026/fieldflow/icons/cda.svg'
where slug='cda-intergeneraciones-2026';

comment on table public.fieldflow_tournament_catalog is 'Public tournament directory only; original sport data and permissions remain independent. Athletics and Academics excluded.';
comment on view public.fieldflow_my_tournaments is 'Current user assignments derived from the existing authorization sources; no global client-side permission list.';
commit;
