import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export default function ScanScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>QR Scanner</Text>

      <Text style={styles.text}>
        Later, this screen will open the phone camera and scan real QR codes.
      </Text>

      <Pressable 
        style={styles.button} 
        onPress={() => router.replace('/')}
      >
        <Text style={styles.buttonText}>Pretend QR unlocked a clue</Text>
      </Pressable>

      <Pressable 
        style={styles.secondaryButton} 
        onPress={() => router.push('/minigames/cipher')}
      >
        <Text style={styles.secondaryButtonText}>Pretend QR opened minigame</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
    gap: 20,
  },
  title: {
    fontSize: 32,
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
  secondaryButton: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#dddddd',
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#111111',
    fontSize: 16,
    fontWeight: '700',
  },
});