import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useGame } from '../src/context/GameContext';
import { supabase } from '../src/lib/supabase';

type ScanQrResponse =
  | {
      action: 'JOINED_TEAM';
      teamId: string;
      teamName: string;
      message: string;
    }
  | {
      action: 'CLUE_UNLOCKED';
      clueId: string;
      message: string;
    }
  | {
      action: 'OPEN_MINIGAME';
      minigameKey: string;
      clueId: string;
      message: string;
    };

type ScanQrErrorResponse = {
  error: string;
};

export default function ScanScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const { setTeamFromServer, unlockClue } = useGame();

  async function handleQrScanned(data: string) {
    if (scanned) return;

    setScanned(true);
    setMessage('Checking QR code...');

    const { data: result, error } = await supabase.functions.invoke<
      ScanQrResponse | ScanQrErrorResponse
    >('scan-qr', {
      body: {
        token: data,
      },
    });

    if (error) {
      console.error(error);
      setMessage('Could not contact the QR server.');
      return;
    }

    if (!result) {
      setMessage('No response from QR server.');
      return;
    }

    if ('error' in result) {
      setMessage(result.error);
      return;
    }

    if (result.action === 'JOINED_TEAM') {
      setTeamFromServer(result.teamId, result.teamName);
      setMessage(result.message);

      setTimeout(() => {
        router.replace('/');
      }, 700);

      return;
    }

    if (result.action === 'CLUE_UNLOCKED') {
      unlockClue(result.clueId);
      setMessage(result.message);

      setTimeout(() => {
        router.replace('/');
      }, 700);

      return;
    }

    if (result.action === 'OPEN_MINIGAME') {
      setMessage(result.message);

      setTimeout(() => {
        router.push({
          pathname: '/minigames/[key]',
          params: {
            key: result.minigameKey,
            clueId: result.clueId,
          },
        });
      }, 500);

      return;
    }

    setMessage('Unknown QR response.');
  }

  if (!permission) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>Loading camera permission...</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Camera permission needed</Text>
        <Text style={styles.text}>
          The app needs access to the camera so players can scan QR codes.
        </Text>

        <Pressable style={styles.button} onPress={requestPermission}>
          <Text style={styles.buttonText}>Allow camera</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView
        style={styles.camera}
        facing="back"
        barcodeScannerSettings={{
          barcodeTypes: ['qr'],
        }}
        onBarcodeScanned={({ data }) => handleQrScanned(data)}
      />

      <View style={styles.overlay}>
        <Text style={styles.overlayTitle}>Scan QR Code</Text>
        <Text style={styles.overlayText}>
          Point the camera at a team, clue, or minigame QR code.
        </Text>

        {message ? (
          <View style={styles.resultCard}>
            <Text style={styles.resultText}>{message}</Text>

            <Pressable
              style={styles.secondaryButton}
              onPress={() => {
                setScanned(false);
                setMessage(null);
              }}
            >
              <Text style={styles.secondaryButtonText}>Scan again</Text>
            </Pressable>
          </View>
        ) : null}

        <Pressable style={styles.cancelButton} onPress={() => router.back()}>
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  camera: {
    flex: 1,
  },
  center: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
    gap: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
  },
  text: {
    fontSize: 18,
    lineHeight: 26,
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
  overlay: {
    position: 'absolute',
    left: 24,
    right: 24,
    bottom: 40,
    gap: 12,
  },
  overlayTitle: {
    color: 'white',
    fontSize: 28,
    fontWeight: '900',
  },
  overlayText: {
    color: 'white',
    fontSize: 16,
    lineHeight: 22,
  },
  resultCard: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  resultText: {
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    marginTop: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#dddddd',
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#111111',
    fontSize: 15,
    fontWeight: '700',
  },
  cancelButton: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#111111',
    alignItems: 'center',
  },
  cancelButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '700',
  },
});