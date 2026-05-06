import { useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';

const mockClueSummaries: Record<string, { title: string; summary: string }> = {
  '1': {
    title: 'Burned memo',
    summary:
      'A partially burned memo suggests that someone altered the production numbers before they reached the regional authorities.',
  },
  '4': {
    title: 'Director’s note',
    summary:
      'The director appears to have known that the facility was operating beyond safe limits, but continued to report acceptable figures.',
  },
};

export default function ClueDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const clue = id ? mockClueSummaries[id] : undefined;

  if (!clue) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Unknown clue</Text>
        <Text style={styles.text}>This clue has not been unlocked yet.</Text>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.label}>Unlocked clue</Text>
      <Text style={styles.title}>{clue.title}</Text>
      <Text style={styles.text}>{clue.summary}</Text>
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