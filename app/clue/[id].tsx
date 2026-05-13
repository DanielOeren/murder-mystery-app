import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useGame } from '../../src/context/GameContext';
import { supabase } from '../../src/lib/supabase';

type PdfUrlResponse =
  | {
      signedUrl: string;
    }
  | {
      error: string;
    };

export default function ClueDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { clues, isClueUnlocked, getClueContent } = useGame();
  const [pdfStatus, setPdfStatus] = useState('');

  const clue = clues.find((item) => item.id === id);

  async function openPdf(clueId: string) {
    setPdfStatus('Opening PDF...');

    const { data, error } = await supabase.functions.invoke<PdfUrlResponse>(
      'get-clue-pdf-url',
      {
        body: { clueId },
      }
    );

    if (error) {
      console.error(error);
      setPdfStatus('Could not contact the PDF server.');
      return;
    }

    if (!data) {
      setPdfStatus('No response from the PDF server.');
      return;
    }

    if ('error' in data) {
      setPdfStatus(data.error);
      return;
    }

    await Linking.openURL(data.signedUrl);
    setPdfStatus('PDF opened.');
  }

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
      {content.summary ? <Text style={styles.text}>{content.summary}</Text> : null}

      {content.pdfPath ? (
        <>
          <Pressable style={styles.button} onPress={() => void openPdf(clue.id)}>
            <Text style={styles.buttonText}>Open PDF</Text>
          </Pressable>
          {pdfStatus ? <Text style={styles.statusText}>{pdfStatus}</Text> : null}
        </>
      ) : null}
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
  button: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#111111',
    alignItems: 'center',
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '800',
  },
  statusText: {
    color: '#555555',
    fontSize: 15,
    fontWeight: '700',
  },
});
