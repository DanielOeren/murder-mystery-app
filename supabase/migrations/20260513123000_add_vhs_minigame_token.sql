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
  'MM-GAME-VHS',
  'MINIGAME',
  'vhs',
  true
where not exists (
  select 1
  from public.qr_tokens
  where token = 'MM-GAME-VHS'
);

update public.qr_tokens
set
  kind = 'MINIGAME',
  clue_id = null,
  team_id = null,
  minigame_key = 'vhs',
  active = true
where token = 'MM-GAME-VHS';
