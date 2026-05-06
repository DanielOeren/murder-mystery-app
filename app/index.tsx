import { Link, router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

const mockTeam = {
  name: 'Red Star Investigators',
};

const mockClues = [
  {
    id: '1',
    boxLabel: 'Clue 1',
    title: 'Burned memo',
    unlocked: true,
  },
  {
    id: '2',
    boxLabel: 'Clue 2',
    title: 'Medical report',
    unlocked: false,
  },
  {
    id: '3',
    boxLabel: 'Clue 3',
    title: 'Security log',
    unlocked: false,
  },
  {
    id: '4',
    boxLabel: 'Clue 4',
    title: 'Director’s note',
    unlocked: true,
  },
  {
    id: '5',
    boxLabel: 'Clue 5',
    title: 'Strange keycard',
    unlocked: false,
  },
  {
    id: '6',
    boxLabel: 'Clue 6',
    title: 'Hidden radio message',
    unlocked: false,
  },
];

export default function HomeScreen() {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Murder Mystery</Text>

      <View style={styles.teamCard}>
        <Text style={styles.label}>Current team</Text>
        <Text style={styles.teamName}>{mockTeam.name}</Text>
      </View>

      <Pressable style={styles.scanButton} onPress={() => router.push('/scan')}>
        <Text style={styles.scanButtonText}>Scan QR Code</Text>
      </Pressable>

      <Text style={styles.sectionTitle}>Clue Board</Text>

      <View style={styles.grid}>
        {mockClues.map((clue) => {
          if (!clue.unlocked) {
            return (
              <View key={clue.id} style={styles.lockedBox}>
                <Text style={styles.lockedText}>{clue.boxLabel}</Text>
                <Text style={styles.lockedSubtext}>LOCKED</Text>
              </View>
            );
          }

          return (
            <Link key={clue.id} href={`/clue/${clue.id}`} asChild>
              <Pressable style={styles.unlockedBox}>
                <Text style={styles.unlockedLabel}>{clue.boxLabel}</Text>
                <Text style={styles.unlockedTitle}>{clue.title}</Text>
              </Pressable>
            </Link>
          );
        })}
      </View>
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
});