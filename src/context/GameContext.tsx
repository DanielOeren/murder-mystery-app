import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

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
  team: Team | null;
  unlockedClueIds: string[];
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
  'MM-CLUE-BURNED-MEMO': 'burned-memo',
  'MM-CLUE-MEDICAL-REPORT': 'medical-report',
  'MM-CLUE-DIRECTORS-NOTE': 'directors-note',
  'MM-CLUE-KEYCARD': 'keycard',
  'MM-CLUE-RADIO-MESSAGE': 'radio-message',
};

const MINIGAME_QR_MAP: Record<string, { minigameKey: string; clueId: string }> = {
  'MM-GAME-CIPHER': {
    minigameKey: 'cipher',
    clueId: 'security-log',
  },
};

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [team, setTeam] = useState<Team | null>(null);
  const [unlockedClueIds, setUnlockedClueIds] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    async function loadSavedState() {
      const saved = await AsyncStorage.getItem(STORAGE_KEY);

      if (saved) {
        const parsed: SavedGameState = JSON.parse(saved);
        setTeam(parsed.team);
        setUnlockedClueIds(parsed.unlockedClueIds);
      }

      setHydrated(true);
    }

    loadSavedState();
  }, []);

  useEffect(() => {
    if (!hydrated) return;

    const stateToSave: SavedGameState = {
      team,
      unlockedClueIds,
    };

    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(stateToSave));
  }, [team, unlockedClueIds, hydrated]);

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
      team,
      unlockedClueIds,
      joinTeamFromQr,
      unlockClueFromQr,
      startMinigameFromQr,
      unlockClue,
      isClueUnlocked,
      resetGame,
    }),
    [team, unlockedClueIds]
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