import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useGame } from '../../src/context/GameContext';
import { supabase } from '../../src/lib/supabase';

type SignedUrlResponse =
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
  const [gifStatus, setGifStatus] = useState('');
  const [pngStatus, setPngStatus] = useState('');
  const [gifUrl, setGifUrl] = useState<string | null>(null);
  const [pngUrl, setPngUrl] = useState<string | null>(null);

  const clue = clues.find((item) => item.id === id);
  const content = clue ? getClueContent(clue.id) : undefined;

  useEffect(() => {
    setGifUrl(null);
    setGifStatus('');

    if (!clue || !content?.gifPath || !isClueUnlocked(clue.id)) return;

    void loadGif(clue.id);
  }, [clue?.id, content?.gifPath]);

  useEffect(() => {
    setPngUrl(null);
    setPngStatus('');

    if (!clue || !content?.pngPath || !isClueUnlocked(clue.id)) return;

    void loadPng(clue.id);
  }, [clue?.id, content?.pngPath]);

  async function openPdf(clueId: string) {
    setPdfStatus('Opening PDF...');

    const { data, error } = await supabase.functions.invoke<SignedUrlResponse>(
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

  async function loadGif(clueId: string) {
    setGifStatus('Loading GIF...');

    const { data, error } = await supabase.functions.invoke<SignedUrlResponse>(
      'get-clue-gif-url',
      {
        body: { clueId },
      }
    );

    if (error) {
      console.error(error);
      setGifStatus('Could not contact the GIF server.');
      return;
    }

    if (!data) {
      setGifStatus('No response from the GIF server.');
      return;
    }

    if ('error' in data) {
      setGifStatus(data.error);
      return;
    }

    setGifUrl(data.signedUrl);
    setGifStatus('');
  }

  async function loadPng(clueId: string) {
    setPngStatus('Loading PNG...');

    const { data, error } = await supabase.functions.invoke<SignedUrlResponse>(
      'get-clue-png-url',
      {
        body: { clueId },
      }
    );

    if (error) {
      console.error(error);
      setPngStatus('Could not contact the PNG server.');
      return;
    }

    if (!data) {
      setPngStatus('No response from the PNG server.');
      return;
    }

    if ('error' in data) {
      setPngStatus(data.error);
      return;
    }

    setPngUrl(data.signedUrl);
    setPngStatus('');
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

      {content.pngPath ? (
        <View style={styles.mediaCard}>
          {pngUrl ? (
            <Image source={{ uri: pngUrl }} style={styles.mediaImage} resizeMode="contain" />
          ) : (
            <Text style={styles.statusText}>{pngStatus || 'PNG not loaded.'}</Text>
          )}
          <Pressable style={styles.secondaryButton} onPress={() => void loadPng(clue.id)}>
            <Text style={styles.secondaryButtonText}>Reload PNG</Text>
          </Pressable>
        </View>
      ) : null}

      {content.gifPath ? (
        <View style={styles.mediaCard}>
          {gifUrl ? (
            <Image source={{ uri: gifUrl }} style={styles.mediaImage} resizeMode="contain" />
          ) : (
            <Text style={styles.statusText}>{gifStatus || 'GIF not loaded.'}</Text>
          )}
          <Pressable style={styles.secondaryButton} onPress={() => void loadGif(clue.id)}>
            <Text style={styles.secondaryButtonText}>Reload GIF</Text>
          </Pressable>
        </View>
      ) : null}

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
  mediaCard: {
    backgroundColor: '#111111',
    borderRadius: 16,
    padding: 12,
    gap: 12,
  },
  mediaImage: {
    width: '100%',
    height: 360,
    borderRadius: 12,
    backgroundColor: '#000000',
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
  secondaryButton: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#e5e5e5',
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#111111',
    fontSize: 15,
    fontWeight: '800',
  },
  statusText: {
    color: '#555555',
    fontSize: 15,
    fontWeight: '700',
  },
});
