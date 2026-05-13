import { router } from 'expo-router';
import { supabase } from './supabase';

type ScanQrResponse =
  | {
      action: 'JOINED_TEAM';
      teamId: string;
      teamName: string;
      message: string;
    }
  | {
      action: 'CLUE_UNLOCKED';
      clueId: string;
      message: string;
    }
  | {
      action: 'OPEN_MINIGAME';
      minigameKey: string;
      clueId?: string | null;
      message: string;
    };

type ScanQrErrorResponse = {
  error: string;
};

type ScanQrHandlers = {
  setMessage: (message: string) => void;
  setTeamFromServer: (teamId: string, teamName: string) => void;
  unlockClue: (clueId: string) => void;
  unlockMinigame: (minigameKey: string) => void;
};

async function saveUnlockedMinigame(minigameKey: string) {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) {
    throw userError;
  }

  if (!user) {
    throw new Error('No signed-in user found.');
  }

  const { data: membership, error: membershipError } = await supabase
    .from('team_members')
    .select('team_id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();

  if (membershipError) {
    throw membershipError;
  }

  if (!membership) {
    throw new Error('You need to join a team before opening minigames.');
  }

  const { error: saveError } = await supabase.from('team_minigames').upsert(
    {
      team_id: membership.team_id,
      minigame_key: minigameKey,
      unlocked_by: user.id,
    },
    {
      onConflict: 'team_id,minigame_key',
      ignoreDuplicates: true,
    }
  );

  if (saveError) {
    throw saveError;
  }
}

function pushMinigameRoute(minigameKey: string, clueId?: string | null) {
  if (minigameKey === 'vhs') {
    router.push('/minigames/vhs');
    return;
  }

  router.push({
    pathname: '/minigames/[key]',
    params: {
      key: minigameKey,
      clueId: clueId ?? undefined,
    },
  });
}

export async function handleScanQrToken(
  token: string,
  { setMessage, setTeamFromServer, unlockClue, unlockMinigame }: ScanQrHandlers
) {
  setMessage('Checking QR code...');

  const { data: result, error } = await supabase.functions.invoke<
    ScanQrResponse | ScanQrErrorResponse
  >('scan-qr', {
    body: {
      token,
    },
  });

  if (error) {
    console.error(error);
    setMessage('Could not contact the QR server.');
    return;
  }

  if (!result) {
    setMessage('No response from QR server.');
    return;
  }

  if ('error' in result) {
    setMessage(result.error);
    return;
  }

  if (result.action === 'JOINED_TEAM') {
    setTeamFromServer(result.teamId, result.teamName);
    setMessage(result.message);

    setTimeout(() => {
      router.replace('/');
    }, 700);

    return;
  }

  if (result.action === 'CLUE_UNLOCKED') {
    unlockClue(result.clueId);
    setMessage(result.message);

    setTimeout(() => {
      router.replace('/');
    }, 700);

    return;
  }

  if (result.action === 'OPEN_MINIGAME') {
    try {
      await saveUnlockedMinigame(result.minigameKey);
      setMessage('Minigame unlocked.');
    } catch (saveError) {
      console.error(saveError);
      setMessage('Minigame opened, but progress could not be saved.');
    }

    unlockMinigame(result.minigameKey);

    setTimeout(() => {
      pushMinigameRoute(result.minigameKey, result.clueId);
    }, 500);

    return;
  }

  setMessage('Unknown QR response.');
}
