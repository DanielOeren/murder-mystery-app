import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const PDF_BUCKET = 'clue-pdfs';

type Body = {
  clueId?: string;
};

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return reply({ error: 'Method not allowed.' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !serviceRoleKey) {
      return reply({ error: 'Missing Supabase server environment variables.' }, 500);
    }

    const authHeader = req.headers.get('Authorization');

    if (!authHeader) {
      return reply({ error: 'Missing Authorization header.' }, 401);
    }

    const jwt = authHeader.replace('Bearer ', '');
    const client = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const {
      data: { user },
      error: userError,
    } = await client.auth.getUser(jwt);

    if (userError || !user) {
      return reply({ error: 'Invalid user session.' }, 401);
    }

    const body = (await req.json()) as Body;
    const clueId = body.clueId?.trim();

    if (!clueId) {
      return reply({ error: 'Missing clue id.' }, 400);
    }

    const { data: membership, error: membershipError } = await client
      .from('team_members')
      .select('team_id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle();

    if (membershipError) throw membershipError;

    if (!membership) {
      return reply({ error: 'You must join a team before opening clues.' }, 403);
    }

    const { data: unlocked, error: unlockedError } = await client
      .from('team_clues')
      .select('clue_id')
      .eq('team_id', membership.team_id)
      .eq('clue_id', clueId)
      .maybeSingle();

    if (unlockedError) throw unlockedError;

    if (!unlocked) {
      return reply({ error: 'This clue is locked.' }, 403);
    }

    const { data: content, error: contentError } = await client
      .from('clue_contents')
      .select('pdf_path')
      .eq('clue_id', clueId)
      .single();

    if (contentError) throw contentError;

    if (!content?.pdf_path) {
      return reply({ error: 'This clue does not have a PDF attached.' }, 404);
    }

    const { data: signed, error: signedError } = await client.storage
      .from(PDF_BUCKET)
      .createSignedUrl(content.pdf_path, 60 * 10);

    if (signedError) throw signedError;

    return reply({ signedUrl: signed.signedUrl });
  } catch (error) {
    console.error(error);
    return reply(
      { error: error instanceof Error ? error.message : 'Unexpected server error.' },
      500
    );
  }
});
