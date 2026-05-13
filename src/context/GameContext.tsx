import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { ensureAnonymousUser } from '../lib/auth';
import { supabase } from '../lib/supabase';

type Team = {
  id: string;
  name: string;
};

export type ClueMetadata = {
  id: string;
  clueKey: string;
  boxLabel: string;
  sortOrder: number;
};

export type ClueContent = {
  clueId: string;
  title: string;
  summary: string;
  pdfPath: string | null;
  gifPath: string | null;
  pngPath: string | null;
  pngPaths: string[];
};

type SavedGameState = {
  team: Team | null;
  unlockedClueIds: string[];
  unlockedMinigameKeys: string[];
};

type GameContextValue = {
  userId: string | null;
  authError: string | null;
  syncError: string | null;

  team: Team | null;
  clues: ClueMetadata[];
  clueContents: ClueContent[];
  unlockedClueIds: string[];
  unlockedMinigameKeys: string[];

  setTeamFromServer: (teamId: string, teamName: string) => void;
  unlockClue: (clueId: string) => void;
  unlockMinigame: (minigameKey: string) => void;
  isClueUnlocked: (clueId: string) => boolean;
  isMinigameUnlocked: (minigameKey: string) => boolean;
  getClueContent: (clueId: string) => ClueContent | undefined;
  refreshFromSupabase: () => Promise<void>;
  resetGame: () => void;
};

const STORAGE_KEY = 'murderMysteryGameState';

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [team, setTeam] = useState<Team | null>(null);
  const [clues, setClues] = useState<ClueMetadata[]>([]);
  const [clueContents, setClueContents] = useState<ClueContent[]>([]);
  const [unlockedClueIds, setUnlockedClueIds] = useState<string[]>([]);
  const [unlockedMinigameKeys, setUnlockedMinigameKeys] = useState<string[]>([]);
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
          setUnlockedMinigameKeys(parsed.unlockedMinigameKeys ?? []);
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
          unlockedMinigameKeys,
        };

        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(stateToSave));
      } catch (error) {
        console.error('Could not save game state:', error);
      }
    }

    saveState();
  }, [team, unlockedClueIds, unlockedMinigameKeys, hydrated]);

  async function loadClueMetadata() {
    const { data, error } = await supabase
      .from('clues')
      .select('id, clue_key, box_label, sort_order')
      .order('sort_order', { ascending: true });

    if (error) {
      throw error;
    }

    setClues(
      data.map((row) => ({
        id: row.id,
        clueKey: row.clue_key,
        boxLabel: row.box_label,
        sortOrder: row.sort_order,
      }))
    );
  }

  async function loadUnlockedClueContents() {
    const { data: contentRows, error: contentError } = await supabase
      .from('clue_contents')
      .select('clue_id, title, summary, pdf_path, gif_path, png_path');

    if (contentError) {
      throw contentError;
    }

    const { data: pngRows, error: pngError } = await supabase
      .from('clue_pngs')
      .select('clue_id, png_path, sort_order')
      .order('sort_order', { ascending: true });

    if (pngError) {
      throw pngError;
    }

    const pngPathsByClueId = new Map<string, string[]>();

    (pngRows ?? []).forEach((row) => {
      const current = pngPathsByClueId.get(row.clue_id) ?? [];
      current.push(row.png_path);
      pngPathsByClueId.set(row.clue_id, current);
    });

    setClueContents(
      contentRows.map((row) => {
        const galleryPaths = pngPathsByClueId.get(row.clue_id) ?? [];
        const fallbackPaths = row.png_path ? [row.png_path] : [];

        return {
          clueId: row.clue_id,
          title: row.title,
          summary: row.summary,
          pdfPath: row.pdf_path ?? null,
          gifPath: row.gif_path ?? null,
          pngPath: row.png_path ?? null,
          pngPaths: galleryPaths.length > 0 ? galleryPaths : fallbackPaths,
        };
      })
    );
  }

  async function loadUnlockedMinigames(teamId: string) {
    const { data, error } = await supabase
      .from('team_minigames')
      .select('minigame_key')
      .eq('team_id', teamId);

    if (error) {
      throw error;
    }

    setUnlockedMinigameKeys(data?.map((row) => row.minigame_key) ?? []);
  }

  async function refreshFromSupabase() {
    try {
      setSyncError(null);

      await loadClueMetadata();

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) {
        throw userError;
      }

      if (!user) {
        return;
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
        setTeam(null);
        setUnlockedClueIds([]);
        setUnlockedMinigameKeys([]);
        setClueContents([]);
        return;
      }

      const { data: teamData, error: teamError } = await supabase
        .from('teams')
        .select('id, name')
        .eq('id', membership.team_id)
        .single();

      if (teamError) {
        throw teamError;
      }

      setTeam({
        id: teamData.id,
        name: teamData.name,
      });

      const { data: unlockedRows, error: unlockedError } = await supabase
        .from('team_clues')
        .select('clue_id')
        .eq('team_id', membership.team_id);

      if (unlockedError) {
        throw unlockedError;
      }

      setUnlockedClueIds(unlockedRows?.map((row) => row.clue_id) ?? []);

      await loadUnlockedMinigames(membership.team_id);
      await loadUnlockedClueContents();
    } catch (error) {
      console.error('Could not sync from Supabase:', error);
      setSyncError('Could not sync game progress.');
    }
  }

  useEffect(() => {
    if (!userId) return;

    refreshFromSupabase();
  }, [userId]);

  useEffect(() => {
    if (!team?.id) return;

    const channel = supabase
      .channel(`team-progress-${team.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'team_clues',
          filter: `team_id=eq.${team.id}`,
        },
        async (payload) => {
          const newClueId = payload.new?.clue_id;

          if (typeof newClueId === 'string') {
            setUnlockedClueIds((current) => {
              if (current.includes(newClueId)) {
                return current;
              }

              return [...current, newClueId];
            });
          }

          await loadUnlockedClueContents();
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'team_minigames',
          filter: `team_id=eq.${team.id}`,
        },
        (payload) => {
          const newMinigameKey = payload.new?.minigame_key;

          if (typeof newMinigameKey === 'string') {
            setUnlockedMinigameKeys((current) => {
              if (current.includes(newMinigameKey)) {
                return current;
              }

              return [...current, newMinigameKey];
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [team?.id]);

  function setTeamFromServer(teamId: string, teamName: string) {
    setTeam({
      id: teamId,
      name: teamName,
    });

    refreshFromSupabase();
  }

  function unlockClue(clueId: string) {
    setUnlockedClueIds((current) => {
      if (current.includes(clueId)) {
        return current;
      }

      return [...current, clueId];
    });

    refreshFromSupabase();
  }

  function unlockMinigame(minigameKey: string) {
    setUnlockedMinigameKeys((current) => {
      if (current.includes(minigameKey)) {
        return current;
      }

      return [...current, minigameKey];
    });
  }

  function isClueUnlocked(clueId: string) {
    return unlockedClueIds.includes(clueId);
  }

  function isMinigameUnlocked(minigameKey: string) {
    return unlockedMinigameKeys.includes(minigameKey);
  }

  function getClueContent(clueId: string) {
    return clueContents.find((content) => content.clueId === clueId);
  }

  function resetGame() {
    setTeam(null);
    setUnlockedClueIds([]);
    setUnlockedMinigameKeys([]);
    setClueContents([]);
    AsyncStorage.removeItem(STORAGE_KEY);

    // This only resets the local phone.
    // It does not remove the player from Supabase team_members.
    // It does not delete unlocked team clues or minigames from Supabase.
  }

  const value = useMemo(
    () => ({
      userId,
      authError,
      syncError,
      team,
      clues,
      clueContents,
      unlockedClueIds,
      unlockedMinigameKeys,
      setTeamFromServer,
      unlockClue,
      unlockMinigame,
      isClueUnlocked,
      isMinigameUnlocked,
      getClueContent,
      refreshFromSupabase,
      resetGame,
    }),
    [
      userId,
      authError,
      syncError,
      team,
      clues,
      clueContents,
      unlockedClueIds,
      unlockedMinigameKeys,
    ]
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
