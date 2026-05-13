import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useGame } from '../src/context/GameContext';

const RADIO_MINIGAME_KEY = 'radio';
const VHS_MINIGAME_KEY = 'vhs';

export default function HomeScreen() {
  const {
    team,
    userId,
    authError,
    syncError,
    clues,
    isClueUnlocked,
    isMinigameUnlocked,
    getClueContent,
    refreshFromSupabase,
    resetGame,
  } = useGame();

  const radioUnlocked = isMinigameUnlocked(RADIO_MINIGAME_KEY);
  const vhsUnlocked = isMinigameUnlocked(VHS_MINIGAME_KEY);
  const visibleClues = clues.filter((clue) => clue.clueKey !== 'radio-message');

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Murder Mystery</Text>

      <View style={styles.teamCard}>
        <Text style={styles.label}>Current team</Text>
        <Text style={styles.teamName}>
          {team ? team.name : 'No team joined yet'}
        </Text>
      </View>

      <View style={styles.teamCard}>
        <Text style={styles.label}>Supabase status</Text>
        <Text style={styles.teamName}>
          {authError ? authError : userId ? 'Connected' : 'Connecting...'}
        </Text>
      </View>

      <View style={styles.teamCard}>
        <Text style={styles.label}>Team sync</Text>
        <Text style={styles.teamName}>
          {syncError ? syncError : team ? 'Synced' : 'No team found'}
        </Text>
      </View>

      <Pressable style={styles.scanButton} onPress={() => router.push('/scan')}>
        <Text style={styles.scanButtonText}>Scan QR Code</Text>
      </Pressable>

      <Text style={styles.sectionTitle}>Clue Board</Text>

      {visibleClues.length === 0 ? (
        <Text style={styles.emptyText}>No regular clues have been created yet.</Text>
      ) : null}

      <View style={styles.grid}>
        {visibleClues.map((clue) => {
          const unlocked = isClueUnlocked(clue.id);
          const content = getClueContent(clue.id);

          if (!unlocked) {
            return (
              <View key={clue.id} style={styles.lockedBox}>
                <Text style={styles.lockedText}>{clue.boxLabel}</Text>
                <Text style={styles.lockedSubtext}>LOCKED</Text>
              </View>
            );
          }

          return (
            <Pressable
              key={clue.id}
              style={styles.unlockedBox}
              onPress={() =>
                router.push({
                  pathname: '/clue/[id]',
                  params: { id: clue.id },
                })
              }
            >
              <Text style={styles.unlockedLabel}>{clue.boxLabel}</Text>
              <Text style={styles.unlockedTitle}>
                {content?.title ?? 'Unlocked clue'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.sectionTitle}>Minigames</Text>

      <View style={styles.grid}>
        {radioUnlocked ? (
          <Pressable
            style={styles.radioBox}
            onPress={() =>
              router.push({
                pathname: '/minigames/[key]',
                params: { key: RADIO_MINIGAME_KEY },
              })
            }
          >
            <Text style={styles.unlockedLabel}>Radio</Text>
            <Text style={styles.unlockedTitle}>Hidden radio message</Text>
            <Text style={styles.radioText}>Open the old radio receiver.</Text>
          </Pressable>
        ) : (
          <View style={styles.lockedBox}>
            <Text style={styles.lockedText}>Radio</Text>
            <Text style={styles.lockedSubtext}>LOCKED</Text>
          </View>
        )}

        {vhsUnlocked ? (
          <Pressable
            style={styles.vhsBox}
            onPress={() => router.push('/minigames/vhs')}
          >
            <Text style={styles.unlockedLabel}>VHS</Text>
            <Text style={styles.unlockedTitle}>Damaged cassette</Text>
            <Text style={styles.radioText}>Untangle the tape and play the phone call.</Text>
          </Pressable>
        ) : (
          <View style={styles.lockedBox}>
            <Text style={styles.lockedText}>VHS</Text>
            <Text style={styles.lockedSubtext}>LOCKED</Text>
          </View>
        )}
      </View>

      <Pressable style={styles.resetButton} onPress={refreshFromSupabase}>
        <Text style={styles.resetButtonText}>Refresh from Supabase</Text>
      </Pressable>

      <Pressable style={styles.resetButton} onPress={resetGame}>
        <Text style={styles.resetButtonText}>Reset local game</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 24,
    gap: 20,
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
  },
  teamCard: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#eeeeee',
  },
  label: {
    fontSize: 14,
    color: '#666666',
  },
  teamName: {
    fontSize: 20,
    fontWeight: '700',
    marginTop: 4,
  },
  scanButton: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#111111',
    alignItems: 'center',
  },
  scanButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 24,
    fontWeight: '700',
  },
  emptyText: {
    fontSize: 16,
    color: '#666666',
    lineHeight: 22,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  lockedBox: {
    width: '47%',
    minHeight: 120,
    borderRadius: 16,
    backgroundColor: '#000000',
    padding: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lockedText: {
    color: '#888888',
    fontSize: 16,
    fontWeight: '700',
  },
  lockedSubtext: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '900',
    marginTop: 8,
  },
  unlockedBox: {
    width: '47%',
    minHeight: 120,
    borderRadius: 16,
    backgroundColor: '#dedede',
    padding: 16,
    justifyContent: 'center',
  },
  radioBox: {
    width: '47%',
    minHeight: 120,
    borderRadius: 16,
    backgroundColor: '#d8c4a5',
    padding: 16,
    justifyContent: 'center',
  },
  vhsBox: {
    width: '47%',
    minHeight: 120,
    borderRadius: 16,
    backgroundColor: '#c8c8c8',
    padding: 16,
    justifyContent: 'center',
  },
  unlockedLabel: {
    color: '#555555',
    fontSize: 14,
  },
  unlockedTitle: {
    color: '#111111',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 8,
  },
  radioText: {
    color: '#3f3428',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 8,
  },
  resetButton: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#eeeeee',
    alignItems: 'center',
  },
  resetButtonText: {
    color: '#111111',
    fontSize: 15,
    fontWeight: '700',
  },
});