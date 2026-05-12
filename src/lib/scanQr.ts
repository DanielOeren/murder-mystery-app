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
    unlockMinigame(result.minigameKey);
    setMessage(result.message);

    setTimeout(() => {
      router.push({
        pathname: '/minigames/[key]',
        params: {
          key: result.minigameKey,
          clueId: result.clueId ?? undefined,
        },
      });
    }, 500);

    return;
  }

  setMessage('Unknown QR response.');
}
