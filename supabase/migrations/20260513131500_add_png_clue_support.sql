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

-- PNG images stay private and are served through Edge Functions after unlock checks.
