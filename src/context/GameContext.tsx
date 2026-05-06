import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
    createContext,
    useContext,
    useEffect,
    useMemo,
    useState,
} from 'react';
import { ensureAnonymousUser } from '../lib/auth';

type Team = {
  id: string;
  name: string;
};

type ScanResult = {
  ok: boolean;
  message: string;
  teamName?: string;
  clueId?: string;
  minigameKey?: string;
};

type SavedGameState = {
  team: Team | null;
  unlockedClueIds: string[];
};

type GameContextValue = {
  userId: string | null;
  authError: string | null;

  team: Team | null;
  unlockedClueIds: string[];

  setTeamFromServer: (teamId: string, teamName: string) => void;

  joinTeamFromQr: (token: string) => ScanResult;
  unlockClueFromQr: (token: string) => ScanResult;
  startMinigameFromQr: (token: string) => ScanResult;

  unlockClue: (clueId: string) => void;
  isClueUnlocked: (clueId: string) => boolean;
  resetGame: () => void;
};

const STORAGE_KEY = 'murderMysteryGameState';

const TEAM_QR_MAP: Record<string, Team> = {
  'MM-TEAM-REDSTAR': {
    id: 'red-star',
    name: 'Red Star Investigators',
  },
  'MM-TEAM-BLACKRAVEN': {
    id: 'black-raven',
    name: 'Black Raven Investigators',
  },
};

const DIRECT_CLUE_QR_MAP: Record<string, string> = {
  'MM-CLUE-BURNED-MEMO': '20000000-0000-0000-0000-000000000001',
  'MM-CLUE-MEDICAL-REPORT': '20000000-0000-0000-0000-000000000002',
  'MM-CLUE-DIRECTORS-NOTE': '20000000-0000-0000-0000-000000000004',
  'MM-CLUE-KEYCARD': '20000000-0000-0000-0000-000000000005',
  'MM-CLUE-RADIO-MESSAGE': '20000000-0000-0000-0000-000000000006',
};

const MINIGAME_QR_MAP: Record<string, { minigameKey: string; clueId: string }> =
  {
    'MM-GAME-CIPHER': {
      minigameKey: 'cipher',
      clueId: '20000000-0000-0000-0000-000000000003',
    },
  };

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [team, setTeam] = useState<Team | null>(null);
  const [unlockedClueIds, setUnlockedClueIds] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    async function signIn() {
      try {
        const user = await ensureAnonymousUser();

        if (!user) {
          throw new Error('No anonymous Supabase user was returned.');
        }

        setUserId(user.id);
        setAuthError(null);
      } catch (error) {
        console.error(error);
        setAuthError('Could not connect to Supabase.');
      }
    }

    signIn();
  }, []);

  useEffect(() => {
    async function loadSavedState() {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);

        if (saved) {
          const parsed: SavedGameState = JSON.parse(saved);
          setTeam(parsed.team);
          setUnlockedClueIds(parsed.unlockedClueIds ?? []);
        }
      } catch (error) {
        console.error('Could not load saved game state:', error);
      } finally {
        setHydrated(true);
      }
    }

    loadSavedState();
  }, []);

  useEffect(() => {
    if (!hydrated) return;

    async function saveState() {
      try {
        const stateToSave: SavedGameState = {
          team,
          unlockedClueIds,
        };

        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(stateToSave));
      } catch (error) {
        console.error('Could not save game state:', error);
      }
    }

    saveState();
  }, [team, unlockedClueIds, hydrated]);

  function setTeamFromServer(teamId: string, teamName: string) {
    setTeam({
      id: teamId,
      name: teamName,
    });
  }

  function joinTeamFromQr(token: string): ScanResult {
    const foundTeam = TEAM_QR_MAP[token];

    if (!foundTeam) {
      return {
        ok: false,
        message: 'Unknown team QR code.',
      };
    }

    setTeam(foundTeam);

    return {
      ok: true,
      message: `Joined ${foundTeam.name}.`,
      teamName: foundTeam.name,
    };
  }

  function unlockClue(clueId: string) {
    setUnlockedClueIds((current) => {
      if (current.includes(clueId)) {
        return current;
      }

      return [...current, clueId];
    });
  }

  function unlockClueFromQr(token: string): ScanResult {
    if (!team) {
      return {
        ok: false,
        message: 'You need to join a team before unlocking clues.',
      };
    }

    const clueId = DIRECT_CLUE_QR_MAP[token];

    if (!clueId) {
      return {
        ok: false,
        message: 'Unknown clue QR code.',
      };
    }

    unlockClue(clueId);

    return {
      ok: true,
      message: 'Clue unlocked.',
      clueId,
    };
  }

  function startMinigameFromQr(token: string): ScanResult {
    if (!team) {
      return {
        ok: false,
        message: 'You need to join a team before opening minigames.',
      };
    }

    const minigame = MINIGAME_QR_MAP[token];

    if (!minigame) {
      return {
        ok: false,
        message: 'Unknown minigame QR code.',
      };
    }

    return {
      ok: true,
      message: 'Minigame opened.',
      minigameKey: minigame.minigameKey,
      clueId: minigame.clueId,
    };
  }

  function isClueUnlocked(clueId: string) {
    return unlockedClueIds.includes(clueId);
  }

  function resetGame() {
    setTeam(null);
    setUnlockedClueIds([]);
    AsyncStorage.removeItem(STORAGE_KEY);
  }

  const value = useMemo(
    () => ({
      userId,
      authError,
      team,
      unlockedClueIds,
      setTeamFromServer,
      joinTeamFromQr,
      unlockClueFromQr,
      startMinigameFromQr,
      unlockClue,
      isClueUnlocked,
      resetGame,
    }),
    [userId, authError, team, unlockedClueIds]
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame() {
  const context = useContext(GameContext);

  if (!context) {
    throw new Error('useGame must be used inside GameProvider');
  }

  return context;
}