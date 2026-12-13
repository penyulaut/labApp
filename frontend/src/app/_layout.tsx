import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LabAssistProvider } from '@/context/labassist-context';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <LabAssistProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#F5F7FA' } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="attendance" options={{ presentation: 'modal' }} />
          <Stack.Screen name="announcements" options={{ presentation: 'modal' }} />
          <Stack.Screen name="swap" options={{ presentation: 'modal' }} />
          <Stack.Screen name="leave" options={{ presentation: 'modal' }} />
          <Stack.Screen name="admin" options={{ presentation: 'modal' }} />
          <Stack.Screen name="login" options={{ presentation: 'modal' }} />
          <Stack.Screen name="register" options={{ presentation: 'modal' }} />
          <Stack.Screen name="forgot" options={{ presentation: 'modal' }} />
        </Stack>
      </LabAssistProvider>
    </SafeAreaProvider>
  );
}
