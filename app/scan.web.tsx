import { router } from 'expo-router';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useGame } from '../src/context/GameContext';
import { handleScanQrToken } from '../src/lib/scanQr';

const QR_READER_ID = 'murder-mystery-qr-reader';

export default function ScanScreen() {
  const [scanned, setScanned] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [scannerReady, setScannerReady] = useState(false);
  const [scannerStarted, setScannerStarted] = useState(false);
  const [manualToken, setManualToken] = useState('');

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const handledScanRef = useRef(false);

  const { setTeamFromServer, unlockClue, unlockMinigame } = useGame();

  async function handleQrScanned(token: string) {
    if (handledScanRef.current) return;

    handledScanRef.current = true;
    setScanned(true);
    await stopScanner();

    await handleScanQrToken(token, {
      setMessage,
      setTeamFromServer,
      unlockClue,
      unlockMinigame,
    });
  }

  async function stopScanner() {
    const scanner = scannerRef.current;

    if (!scanner) return;

    try {
      if (scanner.isScanning) {
        await scanner.stop();
      }

      scanner.clear();
    } catch (error) {
      console.warn('Could not stop QR scanner:', error);
    } finally {
      scannerRef.current = null;
      setScannerReady(false);
      setScannerStarted(false);
    }
  }

  async function startScanner() {
    setScannerError(null);
    setMessage(null);
    setScannerReady(false);
    setScannerStarted(true);
    handledScanRef.current = false;

    try {
      const scanner = new Html5Qrcode(QR_READER_ID, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
      });

      scannerRef.current = scanner;

      await scanner.start(
        {
          facingMode: 'environment',
        },
        {
          fps: 10,
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
            const size = Math.floor(
              Math.min(Math.max(minEdge * 0.72, 160), 320)
            );

            return {
              width: size,
              height: size,
            };
          },
        },
        (decodedText) => {
          void handleQrScanned(decodedText);
        },
        undefined
      );

      setScannerReady(true);
    } catch (error) {
      console.error('Could not start QR scanner:', error);

      try {
        await stopScanner();
      } catch {
        // Ignore cleanup errors.
      }

      setScannerStarted(false);
      setScannerReady(false);
      setScannerError(
        'Could not start the camera. Open this site directly in Safari/Chrome, allow camera access, and try again.'
      );
    }
  }

  useEffect(() => {
    return () => {
      void stopScanner();
    };
  }, []);

  function resetScanner() {
    handledScanRef.current = false;
    setScanned(false);
    setMessage(null);
    setScannerError(null);
    setManualToken('');
    void stopScanner();
  }

  function submitManualToken() {
    const token = manualToken.trim();

    if (!token) {
      setMessage('Enter a QR token first.');
      return;
    }

    void handleQrScanned(token);
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Scan QR Code</Text>
      <Text style={styles.text}>
        Point your phone at a team, clue, or minigame QR code.
      </Text>

      <View style={styles.scannerCard}>
        <View nativeID={QR_READER_ID} style={styles.reader} />

        {!scannerStarted && !scanned ? (
          <View style={styles.startCard}>
            <Text style={styles.startText}>
              Tap the button below to start the camera.
            </Text>

            <Pressable style={styles.button} onPress={() => void startScanner()}>
              <Text style={styles.buttonText}>Start camera</Text>
            </Pressable>
          </View>
        ) : null}

        {scannerStarted && !scannerReady && !scannerError && !scanned ? (
          <Text style={styles.scannerStatus}>Starting camera...</Text>
        ) : null}

        {scannerReady && !scanned ? (
          <Text style={styles.scannerStatus}>Camera ready. Scan a QR code.</Text>
        ) : null}

        {scannerError ? (
          <Text style={styles.errorText}>{scannerError}</Text>
        ) : null}
      </View>

      {message ? (
        <View style={styles.resultCard}>
          <Text style={styles.resultText}>{message}</Text>

          <Pressable style={styles.secondaryButton} onPress={resetScanner}>
            <Text style={styles.secondaryButtonText}>Scan again</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.manualCard}>
        <Text style={styles.label}>Manual QR token</Text>
        <Text style={styles.manualHelp}>
          Use this if the camera does not work on a player&apos;s phone.
        </Text>

        <TextInput
          style={styles.input}
          placeholder="Example: MM-TEAM-KGB"
          value={manualToken}
          onChangeText={setManualToken}
          autoCapitalize="characters"
          autoCorrect={false}
        />

        <Pressable style={styles.button} onPress={submitManualToken}>
          <Text style={styles.buttonText}>Submit token</Text>
        </Pressable>
      </View>

      <Pressable
        style={styles.secondaryButton}
        onPress={() => {
          resetScanner();
          void startScanner();
        }}
      >
        <Text style={styles.secondaryButtonText}>Try camera again</Text>
      </Pressable>

      <Pressable
        style={styles.cancelButton}
        onPress={() => {
          void stopScanner();
          router.back();
        }}
      >
        <Text style={styles.cancelButtonText}>Cancel</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: '100%',
    padding: 24,
    gap: 16,
    backgroundColor: '#f7f4ef',
  },
  title: {
    fontSize: 30,
    fontWeight: '900',
    color: '#171717',
  },
  text: {
    fontSize: 17,
    lineHeight: 24,
    color: '#3f3f46',
  },
  scannerCard: {
    overflow: 'hidden',
    borderRadius: 8,
    backgroundColor: '#111111',
    minHeight: 360,
  },
  reader: {
    minHeight: 260,
  },
  startCard: {
    padding: 16,
    gap: 12,
  },
  startText: {
    color: 'white',
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
  },
  scannerStatus: {
    color: 'white',
    fontSize: 16,
    fontWeight: '700',
    padding: 16,
    textAlign: 'center',
  },
  errorText: {
    color: 'white',
    fontSize: 16,
    lineHeight: 23,
    padding: 16,
    textAlign: 'center',
  },
  resultCard: {
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 16,
    gap: 8,
  },
  resultText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#171717',
  },
  manualCard: {
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 16,
    gap: 12,
  },
  label: {
    color: '#52525b',
    fontSize: 14,
    fontWeight: '700',
  },
  manualHelp: {
    color: '#52525b',
    fontSize: 14,
    lineHeight: 20,
  },
  input: {
    borderWidth: 1,
    borderColor: '#d4d4d8',
    borderRadius: 8,
    padding: 14,
    fontSize: 16,
    backgroundColor: 'white',
  },
  button: {
    padding: 14,
    borderRadius: 8,
    backgroundColor: '#111111',
    alignItems: 'center',
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#e5e5e5',
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#111111',
    fontSize: 15,
    fontWeight: '700',
  },
  cancelButton: {
    padding: 14,
    borderRadius: 8,
    backgroundColor: '#111111',
    alignItems: 'center',
  },
  cancelButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '700',
  },
});
