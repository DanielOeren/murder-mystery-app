alter table public.clue_contents
add column if not exists png_path text;

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'clue-pngs',
  'clue-pngs',
  false,
  52428800,
  array['image/png']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = array['image/png'];

create table if not exists public.clue_pngs (
  id uuid primary key default gen_random_uuid(),
  clue_id uuid not null references public.clues(id) on delete cascade,
  png_path text not null unique,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.clue_pngs enable row level security;

insert into public.clue_pngs (clue_id, png_path, sort_order)
select clue_id, png_path, 0
from public.clue_contents
where png_path is not null
  and not exists (
    select 1
    from public.clue_pngs cp
    where cp.png_path = clue_contents.png_path
  );

drop policy if exists "Team members can read unlocked clue PNG rows" on public.clue_pngs;
create policy "Team members can read unlocked clue PNG rows"
on public.clue_pngs
for select
to authenticated
using (
  exists (
    select 1
    from public.team_members tm
    join public.team_clues tc on tc.team_id = tm.team_id
    where tm.user_id = auth.uid()
      and tc.clue_id = clue_pngs.clue_id
  )
);

drop policy if exists "Admin page can upload staged clue PNGs" on storage.objects;
create policy "Admin page can upload staged clue PNGs"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'clue-pngs'
  and name like 'admin-staged-pngs/%'
);

drop policy if exists "Team members can read unlocked clue PNG gallery" on storage.objects;
create policy "Team members can read unlocked clue PNG gallery"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'clue-pngs'
  and exists (
    select 1
    from public.team_members tm
    join public.team_clues tc on tc.team_id = tm.team_id
    join public.clue_pngs cp on cp.clue_id = tc.clue_id
    where tm.user_id = auth.uid()
      and cp.png_path = storage.objects.name
  )
);

create or replace function public.attach_clue_png(
  p_clue_id uuid,
  p_png_path text,
  p_sort_order integer default null
)
returns void
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  v_sort_order integer;
begin
  if p_png_path is null or p_png_path not like 'admin-staged-pngs/%' then
    raise exception 'Invalid PNG path.';
  end if;

  if not exists (
    select 1
    from storage.objects
    where bucket_id = 'clue-pngs'
      and name = p_png_path
  ) then
    raise exception 'PNG file was not uploaded.';
  end if;

  if p_sort_order is null then
    select coalesce(max(sort_order), -1) + 1
    into v_sort_order
    from public.clue_pngs
    where clue_id = p_clue_id;
  else
    v_sort_order := p_sort_order;
  end if;

  insert into public.clue_pngs (clue_id, png_path, sort_order)
  values (p_clue_id, p_png_path, v_sort_order)
  on conflict (png_path) do update
  set sort_order = excluded.sort_order;

  update public.clue_contents
  set png_path = coalesce(png_path, p_png_path)
  where clue_id = p_clue_id;

  if not found then
    raise exception 'Clue content row was not found.';
  end if;
end;
$$;

grant execute on function public.attach_clue_png(uuid, text, integer) to authenticated;
