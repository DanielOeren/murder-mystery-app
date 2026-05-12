import { useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useGame } from '../../src/context/GameContext';

export default function ClueDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { clues, isClueUnlocked, getClueContent } = useGame();

  const clue = clues.find((item) => item.id === id);

  if (!clue) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Unknown clue</Text>
        <Text style={styles.text}>This clue does not exist.</Text>
      </ScrollView>
    );
  }

  if (!isClueUnlocked(clue.id)) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Locked clue</Text>
        <Text style={styles.text}>This clue has not been unlocked yet.</Text>
      </ScrollView>
    );
  }

  const content = getClueContent(clue.id);

  if (!content) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Unlocked clue</Text>
        <Text style={styles.text}>
          This clue is unlocked, but the clue content has not loaded yet. Go back
          and press Refresh from Supabase.
        </Text>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.label}>Unlocked clue</Text>
      <Text style={styles.title}>{content.title}</Text>
      <Text style={styles.text}>{content.summary}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 24,
    gap: 16,
  },
  label: {
    fontSize: 14,
    color: '#666666',
    fontWeight: '700',
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
  },
  text: {
    fontSize: 18,
    lineHeight: 28,
  },
});