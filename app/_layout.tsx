import { Stack } from 'expo-router';

export default function RootLayout() {
  return (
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
    </Stack>
  );
}