alter table public.clue_contents
add column if not exists gif_path text;

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'clue-gifs',
  'clue-gifs',
  false,
  52428800,
  array['image/gif']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = array['image/gif'];

-- GIFs stay private and are served through Edge Functions after unlock checks.
