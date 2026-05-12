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
  boxLabel: string;
  sortOrder: number;
};

export type ClueContent = {
  clueId: string;
  title: string;
  summary: string;
};

type SavedGameState = {
  team: Team | null;
  unlockedClueIds: string[];
};

type GameContextValue = {
  userId: string | null;
  authError: string | null;
  syncError: string | null;

  team: Team | null;
  clues: ClueMetadata[];
  clueContents: ClueContent[];
  unlockedClueIds: string[];

  setTeamFromServer: (teamId: string, teamName: string) => void;
  unlockClue: (clueId: string) => void;
  isClueUnlocked: (clueId: string) => boolean;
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

  async function loadClueMetadata() {
    const { data, error } = await supabase
      .from('clues')
      .select('id, box_label, sort_order')
      .order('sort_order', { ascending: true });

    if (error) {
      throw error;
    }

    setClues(
      data.map((row) => ({
        id: row.id,
        boxLabel: row.box_label,
        sortOrder: row.sort_order,
      }))
    );
  }

  async function loadUnlockedClueContents() {
    const { data, error } = await supabase
      .from('clue_contents')
      .select('clue_id, title, summary');

    if (error) {
      throw error;
    }

    setClueContents(
      data.map((row) => ({
        clueId: row.clue_id,
        title: row.title,
        summary: row.summary,
      }))
    );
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
      .channel(`team-clues-${team.id}`)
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

  function isClueUnlocked(clueId: string) {
    return unlockedClueIds.includes(clueId);
  }

  function getClueContent(clueId: string) {
    return clueContents.find((content) => content.clueId === clueId);
  }

  function resetGame() {
    setTeam(null);
    setUnlockedClueIds([]);
    setClueContents([]);
    AsyncStorage.removeItem(STORAGE_KEY);

    // This only resets the local phone.
    // It does not remove the player from Supabase team_members.
    // It does not delete unlocked team clues from Supabase.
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
      setTeamFromServer,
      unlockClue,
      isClueUnlocked,
      getClueContent,
      refreshFromSupabase,
      resetGame,
    }),
    [userId, authError, syncError, team, clues, clueContents, unlockedClueIds]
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