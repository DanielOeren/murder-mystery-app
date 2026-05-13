import { Stack } from 'expo-router';
import { GameProvider } from '../src/context/GameContext';

export default function RootLayout() {
  return (
    <GameProvider>
      <Stack>
        <Stack.Screen
          name="index"
          options={{ title: 'Murder Mystery' }}
        />
        <Stack.Screen
          name="scan"
          options={{ title: 'Scan QR Code' }}
        />
        <Stack.Screen
          name="clue/[id]"
          options={{ title: 'Clue' }}
        />
        <Stack.Screen
          name="minigames/[key]"
          options={{ title: 'Minigame' }}
        />
        <Stack.Screen
          name="minigames/vhs"
          options={{ title: 'VHS Cassette' }}
        />
        <Stack.Screen
          name="admin"
          options={{ title: 'Admin' }}
        />
        <Stack.Screen
          name="admin-png-gallery"
          options={{ title: 'PNG Gallery Uploader' }}
        />
      </Stack>
    </GameProvider>
  );
}