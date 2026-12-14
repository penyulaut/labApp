import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { colors } from '@/constants/labassist';
import { LabAssistProvider, useLabAssist } from '@/context/labassist-context';

const PUBLIC_ROUTES = new Set(['login', 'register', 'forgot']);

function AuthGate() {
  const { user, isHydrating } = useLabAssist();
  const segments = useSegments();
  const router = useRouter();
  const rootSegment = segments[0] ?? '';

  useEffect(() => {
    if (isHydrating) return;

    const isPublic = PUBLIC_ROUTES.has(rootSegment);
    if (!user && !isPublic) {
      router.replace('/login');
      return;
    }

    if (user?.role === 'admin' && rootSegment !== 'admin') {
      router.replace('/admin');
      return;
    }

    if (user && (rootSegment === 'login' || rootSegment === 'register')) {
      router.replace('/(tabs)');
      return;
    }

    if (user?.role !== 'admin' && rootSegment === 'admin') {
      router.replace('/(tabs)');
    }
  }, [isHydrating, rootSegment, router, user]);

  if (isHydrating) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color={colors.green} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="login" />
      <Stack.Screen name="register" />
      <Stack.Screen name="forgot" />
      <Stack.Screen name="attendance" options={{ presentation: 'modal' }} />
      <Stack.Screen name="announcements" options={{ presentation: 'modal' }} />
      <Stack.Screen name="swap" options={{ presentation: 'modal' }} />
      <Stack.Screen name="leave" options={{ presentation: 'modal' }} />
      <Stack.Screen name="admin" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <LabAssistProvider>
        <StatusBar style="dark" />
        <AuthGate />
      </LabAssistProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.canvas,
  },
});
