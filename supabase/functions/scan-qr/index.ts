import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type ScanRequestBody = {
  token?: string;
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: corsHeaders,
    });
  }

  if (req.method !== 'POST') {
    return jsonResponse(
      {
        error: 'Method not allowed.',
      },
      405
    );
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse(
        {
          error: 'Missing Supabase server environment variables.',
        },
        500
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const authHeader = req.headers.get('Authorization');

    if (!authHeader) {
      return jsonResponse(
        {
          error: 'Missing Authorization header.',
        },
        401
      );
    }

    const jwt = authHeader.replace('Bearer ', '');

    const {
      data: { user },
      error: userError,
    } = await supabaseAdmin.auth.getUser(jwt);

    if (userError || !user) {
      return jsonResponse(
        {
          error: 'Invalid user session.',
        },
        401
      );
    }

    const body = (await req.json()) as ScanRequestBody;
    const token = body.token?.trim();

    if (!token) {
      return jsonResponse(
        {
          error: 'Missing QR token.',
        },
        400
      );
    }

    const { data: qrToken, error: qrError } = await supabaseAdmin
      .from('qr_tokens')
      .select(
        `
        id,
        game_id,
        token,
        kind,
        team_id,
        clue_id,
        minigame_key,
        active
      `
      )
      .eq('token', token)
      .eq('active', true)
      .maybeSingle();

    if (qrError) {
      return jsonResponse(
        {
          error: qrError.message,
        },
        500
      );
    }

    if (!qrToken) {
      return jsonResponse({
        error: 'Unknown QR code.',
      });
    }

    if (qrToken.kind === 'TEAM_JOIN') {
      if (!qrToken.team_id) {
        return jsonResponse(
          {
            error: 'Team QR code is missing team_id.',
          },
          500
        );
      }

      // One device/user should belong to one active team at a time.
      // This prevents stale memberships from making the app refresh back
      // to a previously joined group after scanning a new team QR code.
      const { error: clearMembershipError } = await supabaseAdmin
        .from('team_members')
        .delete()
        .eq('user_id', user.id);

      if (clearMembershipError) {
        return jsonResponse(
          {
            error: clearMembershipError.message,
          },
          500
        );
      }

      const { error: joinError } = await supabaseAdmin
        .from('team_members')
        .insert({
          team_id: qrToken.team_id,
          user_id: user.id,
        });

      if (joinError) {
        return jsonResponse(
          {
            error: joinError.message,
          },
          500
        );
      }

      const { data: team, error: teamError } = await supabaseAdmin
        .from('teams')
        .select('id, name')
        .eq('id', qrToken.team_id)
        .single();

      if (teamError) {
        return jsonResponse(
          {
            error: teamError.message,
          },
          500
        );
      }

      return jsonResponse({
        action: 'JOINED_TEAM',
        teamId: team.id,
        teamName: team.name,
        message: `Joined ${team.name}.`,
      });
    }

    if (qrToken.kind === 'DIRECT_CLUE') {
      if (!qrToken.clue_id) {
        return jsonResponse(
          {
            error: 'Clue QR code is missing clue_id.',
          },
          500
        );
      }

      const { data: membership, error: membershipError } = await supabaseAdmin
        .from('team_members')
        .select('team_id')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle();

      if (membershipError) {
        return jsonResponse(
          {
            error: membershipError.message,
          },
          500
        );
      }

      if (!membership) {
        return jsonResponse({
          error: 'You need to join a team before unlocking clues.',
        });
      }

      const { error: unlockError } = await supabaseAdmin
        .from('team_clues')
        .upsert(
          {
            team_id: membership.team_id,
            clue_id: qrToken.clue_id,
            unlocked_by: user.id,
          },
          {
            onConflict: 'team_id,clue_id',
            ignoreDuplicates: true,
          }
        );

      if (unlockError) {
        return jsonResponse(
          {
            error: unlockError.message,
          },
          500
        );
      }

      return jsonResponse({
        action: 'CLUE_UNLOCKED',
        clueId: qrToken.clue_id,
        message: 'Clue unlocked.',
      });
    }

    if (qrToken.kind === 'MINIGAME') {
      if (!qrToken.minigame_key) {
        return jsonResponse(
          {
            error: 'Minigame QR code is missing minigame_key.',
          },
          500
        );
      }

      const { data: membership, error: membershipError } = await supabaseAdmin
        .from('team_members')
        .select('team_id')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle();

      if (membershipError) {
        return jsonResponse(
          {
            error: membershipError.message,
          },
          500
        );
      }

      if (!membership) {
        return jsonResponse({
          error: 'You need to join a team before opening minigames.',
        });
      }

      return jsonResponse({
        action: 'OPEN_MINIGAME',
        minigameKey: qrToken.minigame_key,
        clueId: qrToken.clue_id ?? null,
        message: 'Minigame opened.',
      });
    }

    return jsonResponse(
      {
        error: 'Unsupported QR code type.',
      },
      400
    );
  } catch (error) {
    console.error(error);

    return jsonResponse(
      {
        error: 'Unexpected server error.',
      },
      500
    );
  }
});
