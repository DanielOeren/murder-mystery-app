import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const PDF_BUCKET = 'clue-pdfs';
const PNG_BUCKET = 'clue-pngs';
const DEFAULT_GAME_ID = '00000000-0000-0000-0000-000000000001';
const EMPTY_UUID = '00000000-0000-0000-0000-000000000000';

type Body = {
  adminPassword?: string;
  action?: string;
  payload?: Record<string, unknown>;
};

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function txt(value: unknown, fallback = '') {
  return typeof value === 'string' ? value.trim() : fallback;
}

function num(value: unknown, fallback = 0) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function bool(value: unknown, fallback = false) {
  return typeof value === 'boolean' ? value : fallback;
}

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || crypto.randomUUID();
}

function fromBase64(base64: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function assertAdmin(password?: string) {
  const expected = Deno.env.get('ADMIN_PASSWORD');
  if (!expected) throw new Error('ADMIN_PASSWORD secret is not configured in Supabase.');
  if (!password || password !== expected) throw new Error('Invalid admin password.');
}

function makeAdminClient() {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) throw new Error('Missing Supabase server environment variables.');
  return createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
}

async function uploadPdfIfPresent(client: ReturnType<typeof createClient>, clueId: string, payload: Record<string, unknown>, currentPath?: string | null) {
  const pdfBase64 = txt(payload.pdfBase64);
  const pdfName = txt(payload.pdfName, 'clue.pdf');
  if (!pdfBase64) return currentPath ?? null;
  const path = `${clueId}/${Date.now()}-${slugify(pdfName.replace(/\.pdf$/i, ''))}.pdf`;
  const { error } = await client.storage.from(PDF_BUCKET).upload(path, fromBase64(pdfBase64), { contentType: 'application/pdf', upsert: false });
  if (error) throw error;
  return path;
}

async function uploadPngIfPresent(client: ReturnType<typeof createClient>, clueId: string, payload: Record<string, unknown>, currentPath?: string | null) {
  const pngBase64 = txt(payload.pngBase64);
  const pngName = txt(payload.pngName, 'clue.png');
  if (!pngBase64) return currentPath ?? null;
  const path = `${clueId}/${Date.now()}-${slugify(pngName.replace(/\.png$/i, ''))}.png`;
  const { error } = await client.storage.from(PNG_BUCKET).upload(path, fromBase64(pngBase64), { contentType: 'image/png', upsert: false });
  if (error) throw error;
  return path;
}

async function listAll(client: ReturnType<typeof createClient>) {
  const [{ data: clues, error: cluesError }, { data: teams, error: teamsError }] = await Promise.all([
    client.from('clues').select('id, game_id, clue_key, box_label, sort_order, clue_contents(title, summary, pdf_path, png_path), qr_tokens(id, token, active, kind)').order('sort_order', { ascending: true }),
    client.from('teams').select('id, game_id, name, join_code, created_at, qr_tokens(id, token, active, kind)').order('name', { ascending: true }),
  ]);
  if (cluesError) throw cluesError;
  if (teamsError) throw teamsError;
  return { clues: clues ?? [], teams: teams ?? [] };
}

async function createClue(client: ReturnType<typeof createClient>, payload: Record<string, unknown>) {
  const game_id = txt(payload.gameId, DEFAULT_GAME_ID);
  const title = txt(payload.title, 'Untitled clue');
  const summary = txt(payload.summary);
  const box_label = txt(payload.boxLabel, title);
  const clue_key = txt(payload.clueKey, slugify(title));
  const sort_order = num(payload.sortOrder, 1);
  const token = txt(payload.qrToken);
  if (!token) throw new Error('QR code text is required.');
  const { data: clue, error: clueError } = await client.from('clues').insert({ game_id, clue_key, box_label, sort_order }).select('id').single();
  if (clueError) throw clueError;
  const pdf_path = await uploadPdfIfPresent(client, clue.id, payload);
  const png_path = await uploadPngIfPresent(client, clue.id, payload);
  const { error: contentError } = await client.from('clue_contents').insert({ clue_id: clue.id, title, summary, pdf_path, png_path });
  if (contentError) throw contentError;
  const { error: tokenError } = await client.from('qr_tokens').insert({ game_id, token, kind: 'DIRECT_CLUE', clue_id: clue.id, active: true });
  if (tokenError) throw tokenError;
  return { id: clue.id };
}

async function updateClue(client: ReturnType<typeof createClient>, payload: Record<string, unknown>) {
  const id = txt(payload.id);
  if (!id) throw new Error('Missing clue id.');
  const game_id = txt(payload.gameId, DEFAULT_GAME_ID);
  const title = txt(payload.title, 'Untitled clue');
  const summary = txt(payload.summary);
  const box_label = txt(payload.boxLabel, title);
  const clue_key = txt(payload.clueKey, slugify(title));
  const sort_order = num(payload.sortOrder, 1);
  const token = txt(payload.qrToken);
  const active = bool(payload.active, true);
  const { data: existingContent, error: existingError } = await client.from('clue_contents').select('pdf_path, png_path').eq('clue_id', id).maybeSingle();
  if (existingError) throw existingError;
  const pdf_path = await uploadPdfIfPresent(client, id, payload, existingContent?.pdf_path ?? null);
  const png_path = await uploadPngIfPresent(client, id, payload, existingContent?.png_path ?? null);
  const { error: clueError } = await client.from('clues').update({ game_id, clue_key, box_label, sort_order }).eq('id', id);
  if (clueError) throw clueError;
  const { error: contentError } = await client.from('clue_contents').upsert({ clue_id: id, title, summary, pdf_path, png_path }, { onConflict: 'clue_id' });
  if (contentError) throw contentError;
  if (token) {
    const { data: existingToken, error: existingTokenError } = await client.from('qr_tokens').select('id').eq('clue_id', id).eq('kind', 'DIRECT_CLUE').limit(1).maybeSingle();
    if (existingTokenError) throw existingTokenError;
    if (existingToken) {
      const { error } = await client.from('qr_tokens').update({ token, game_id, active }).eq('id', existingToken.id);
      if (error) throw error;
    } else {
      const { error } = await client.from('qr_tokens').insert({ game_id, token, kind: 'DIRECT_CLUE', clue_id: id, active });
      if (error) throw error;
    }
  }
  return { id };
}

async function deleteClue(client: ReturnType<typeof createClient>, payload: Record<string, unknown>) {
  const id = txt(payload.id);
  if (!id) throw new Error('Missing clue id.');
  const { data: content } = await client.from('clue_contents').select('pdf_path, png_path').eq('clue_id', id).maybeSingle();
  if (content?.pdf_path) await client.storage.from(PDF_BUCKET).remove([content.pdf_path]);
  if (content?.png_path) await client.storage.from(PNG_BUCKET).remove([content.png_path]);
  await client.from('qr_tokens').delete().eq('clue_id', id);
  await client.from('team_clues').delete().eq('clue_id', id);
  await client.from('clue_contents').delete().eq('clue_id', id);
  const { error } = await client.from('clues').delete().eq('id', id);
  if (error) throw error;
  return { id };
}

async function createTeam(client: ReturnType<typeof createClient>, payload: Record<string, unknown>) {
  const game_id = txt(payload.gameId, DEFAULT_GAME_ID);
  const name = txt(payload.name);
  const join_code = txt(payload.joinCode, slugify(name).toUpperCase());
  const token = txt(payload.qrToken, `MM-TEAM-${join_code}`);
  if (!name) throw new Error('Team name is required.');
  const { data: team, error: teamError } = await client.from('teams').insert({ game_id, name, join_code }).select('id').single();
  if (teamError) throw teamError;
  const { error: tokenError } = await client.from('qr_tokens').insert({ game_id, token, kind: 'TEAM_JOIN', team_id: team.id, active: true });
  if (tokenError) throw tokenError;
  return { id: team.id };
}

async function updateTeam(client: ReturnType<typeof createClient>, payload: Record<string, unknown>) {
  const id = txt(payload.id);
  if (!id) throw new Error('Missing team id.');
  const game_id = txt(payload.gameId, DEFAULT_GAME_ID);
  const name = txt(payload.name);
  const join_code = txt(payload.joinCode, slugify(name).toUpperCase());
  const token = txt(payload.qrToken);
  const active = bool(payload.active, true);
  if (!name) throw new Error('Team name is required.');
  const { error: teamError } = await client.from('teams').update({ game_id, name, join_code }).eq('id', id);
  if (teamError) throw teamError;
  if (token) {
    const { data: existingToken, error: existingTokenError } = await client.from('qr_tokens').select('id').eq('team_id', id).eq('kind', 'TEAM_JOIN').limit(1).maybeSingle();
    if (existingTokenError) throw existingTokenError;
    if (existingToken) {
      const { error } = await client.from('qr_tokens').update({ token, game_id, active }).eq('id', existingToken.id);
      if (error) throw error;
    } else {
      const { error } = await client.from('qr_tokens').insert({ game_id, token, kind: 'TEAM_JOIN', team_id: id, active });
      if (error) throw error;
    }
  }
  return { id };
}

async function deleteTeam(client: ReturnType<typeof createClient>, payload: Record<string, unknown>) {
  const id = txt(payload.id);
  if (!id) throw new Error('Missing team id.');
  await client.from('qr_tokens').delete().eq('team_id', id);
  await client.from('team_clues').delete().eq('team_id', id);
  await client.from('team_minigames').delete().eq('team_id', id);
  await client.from('team_members').delete().eq('team_id', id);
  const { error } = await client.from('teams').delete().eq('id', id);
  if (error) throw error;
  return { id };
}

async function resetAllTeamProgress(client: ReturnType<typeof createClient>) {
  const { count: clueUnlocksCleared, error: cluesError } = await client
    .from('team_clues')
    .delete({ count: 'exact' })
    .neq('team_id', EMPTY_UUID);
  if (cluesError) throw cluesError;

  const { count: minigamesCleared, error: minigamesError } = await client
    .from('team_minigames')
    .delete({ count: 'exact' })
    .neq('team_id', EMPTY_UUID);
  if (minigamesError) throw minigamesError;

  const { count: teamMembersCleared, error: membersError } = await client
    .from('team_members')
    .delete({ count: 'exact' })
    .neq('team_id', EMPTY_UUID);
  if (membersError) throw membersError;

  return {
    teamMembersCleared: teamMembersCleared ?? 0,
    clueUnlocksCleared: clueUnlocksCleared ?? 0,
    minigamesCleared: minigamesCleared ?? 0,
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed.' }, 405);
  try {
    const body = (await req.json()) as Body;
    assertAdmin(body.adminPassword);
    const client = makeAdminClient();
    const payload = body.payload ?? {};
    let result: unknown;
    if (body.action === 'list') result = await listAll(client);
    else if (body.action === 'create_clue') result = await createClue(client, payload);
    else if (body.action === 'update_clue') result = await updateClue(client, payload);
    else if (body.action === 'delete_clue') result = await deleteClue(client, payload);
    else if (body.action === 'create_team') result = await createTeam(client, payload);
    else if (body.action === 'update_team') result = await updateTeam(client, payload);
    else if (body.action === 'delete_team') result = await deleteTeam(client, payload);
    else if (body.action === 'reset_all_team_progress') result = await resetAllTeamProgress(client);
    else return reply({ error: 'Unsupported admin action.' }, 400);
    return reply({ ok: true, result });
  } catch (error) {
    console.error(error);
    return reply({ error: error instanceof Error ? error.message : 'Unexpected server error.' }, 400);
  }
});
