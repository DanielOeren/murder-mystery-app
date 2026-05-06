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

type SavedGameState = {
  team: Team | null;
  unlockedClueIds: string[];
};

type GameContextValue = {
  userId: string | null;
  authError: string | null;
  syncError: string | null;

  team: Team | null;
  unlockedClueIds: string[];

  setTeamFromServer: (teamId: string, teamName: string) => void;
  unlockClue: (clueId: string) => void;
  isClueUnlocked: (clueId: string) => boolean;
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

  async function refreshFromSupabase() {
    try {
      setSyncError(null);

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

      setUnlockedClueIds(
        unlockedRows?.map((row) => row.clue_id) ?? []
      );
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
        (payload) => {
          const newClueId = payload.new?.clue_id;

          if (typeof newClueId === 'string') {
            setUnlockedClueIds((current) => {
              if (current.includes(newClueId)) {
                return current;
              }

              return [...current, newClueId];
            });
          } else {
            refreshFromSupabase();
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

  function isClueUnlocked(clueId: string) {
    return unlockedClueIds.includes(clueId);
  }

  function resetGame() {
    setTeam(null);
    setUnlockedClueIds([]);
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
      unlockedClueIds,
      setTeamFromServer,
      unlockClue,
      isClueUnlocked,
      refreshFromSupabase,
      resetGame,
    }),
    [userId, authError, syncError, team, unlockedClueIds]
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