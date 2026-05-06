import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useGame } from '../src/context/GameContext';

export default function ScanScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const { joinTeamFromQr, unlockClueFromQr, startMinigameFromQr } = useGame();

  function handleQrScanned(data: string) {
    if (scanned) return;

    setScanned(true);

    if (data.startsWith('MM-TEAM-')) {
      const result = joinTeamFromQr(data);
      setMessage(result.message);

      if (result.ok) {
        setTimeout(() => router.replace('/'), 700);
      }

      return;
    }

    if (data.startsWith('MM-CLUE-')) {
      const result = unlockClueFromQr(data);
      setMessage(result.message);

      if (result.ok) {
        setTimeout(() => router.replace('/'), 700);
      }

      return;
    }

    if (data.startsWith('MM-GAME-')) {
      const result = startMinigameFromQr(data);
      setMessage(result.message);

      if (result.ok && result.minigameKey && result.clueId) {
        setTimeout(() => {
          router.push({
            pathname: '/minigames/[key]',
            params: {
              key: result.minigameKey,
              clueId: result.clueId,
            },
          });
        }, 500);
      }

      return;
    }

    setMessage('Unknown QR code.');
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