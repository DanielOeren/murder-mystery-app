alter table public.clue_contents
add column if not exists pdf_path text;

create table if not exists public.admin_config (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

alter table public.admin_config enable row level security;

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'clue-pdfs',
  'clue-pdfs',
  false,
  52428800,
  array['application/pdf']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = array['application/pdf'];

-- No public storage object policies are added.
-- PDFs stay private and are served through Edge Functions after admin or unlock checks.
