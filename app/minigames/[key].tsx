import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useGame } from '../../src/context/GameContext';

export default function MinigameScreen() {
  const { key, clueId } = useLocalSearchParams<{ key: string; clueId?: string }>();
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState('');

  const { unlockClue } = useGame();

  function checkAnswer() {
    if (answer.trim().toLowerCase() === 'reactor') {
      if (clueId) {
        unlockClue(clueId);
      }

      setFeedback('Correct. Clue unlocked.');

      setTimeout(() => {
        router.replace('/');
      }, 800);
    } else {
      setFeedback('Wrong answer. Try again.');
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Minigame</Text>
      <Text style={styles.title}>{key}</Text>

      <Text style={styles.text}>
        Decode the word hidden in the message:
      </Text>

      <Text style={styles.puzzle}>
        S F B D U P S
      </Text>

      <Text style={styles.hint}>
        Hint: Each letter is shifted one step forward.
      </Text>

      <TextInput
        style={styles.input}
        placeholder="Enter answer"
        value={answer}
        onChangeText={setAnswer}
        autoCapitalize="none"
      />

      <Pressable style={styles.button} onPress={checkAnswer}>
        <Text style={styles.buttonText}>Submit answer</Text>
      </Pressable>

      {feedback ? <Text style={styles.feedback}>{feedback}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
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
  },
  puzzle: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 4,
    textAlign: 'center',
    marginVertical: 12,
  },
  hint: {
    fontSize: 16,
    color: '#666666',
  },
  input: {
    borderWidth: 1,
    borderColor: '#cccccc',
    borderRadius: 12,
    padding: 14,
    fontSize: 18,
  },
  button: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#111111',
    alignItems: 'center',
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '700',
  },
  feedback: {
    fontSize: 18,
    fontWeight: '700',
  },
});