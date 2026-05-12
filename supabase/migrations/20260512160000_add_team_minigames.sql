create table if not exists public.team_minigames (
  team_id uuid not null references public.teams(id) on delete cascade,
  minigame_key text not null,
  unlocked_by uuid references auth.users(id) on delete set null,
  unlocked_at timestamptz not null default now(),
  primary key (team_id, minigame_key)
);

alter table public.team_minigames enable row level security;

drop policy if exists "Team members can read team minigames" on public.team_minigames;
create policy "Team members can read team minigames"
on public.team_minigames
for select
to authenticated
using (
  exists (
    select 1
    from public.team_members tm
    where tm.team_id = team_minigames.team_id
      and tm.user_id = auth.uid()
  )
);

drop policy if exists "Team members can unlock team minigames" on public.team_minigames;
create policy "Team members can unlock team minigames"
on public.team_minigames
for insert
to authenticated
with check (
  unlocked_by = auth.uid()
  and exists (
    select 1
    from public.team_members tm
    where tm.team_id = team_minigames.team_id
      and tm.user_id = auth.uid()
  )
);

insert into public.qr_tokens (
  id,
  game_id,
  token,
  kind,
  minigame_key,
  active
)
select
  gen_random_uuid(),
  '00000000-0000-0000-0000-000000000001',
  'MM-GAME-RADIO',
  'MINIGAME',
  'radio',
  true
where not exists (
  select 1
  from public.qr_tokens
  where token = 'MM-GAME-RADIO'
);

-- If the old radio clue QR has already been printed, keep it usable.
-- It should open the radio minigame, not unlock a written clue.
update public.qr_tokens
set
  kind = 'MINIGAME',
  clue_id = null,
  minigame_key = 'radio',
  active = true
where token = 'MM-CLUE-RADIO-MESSAGE';
