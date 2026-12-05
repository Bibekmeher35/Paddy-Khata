import '../global.css';
import { Slot, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { DataProvider } from '../src/context/DataContext';

function AuthGate() {
  const { session, isAuthLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  const rootSegment = segments[0];

  useEffect(() => {
    if (isAuthLoading) return;
    const inLogin = rootSegment === 'login';
    const inCollector = rootSegment === '(collector)';
    const inFarmer = rootSegment === '(farmer)';

    if (!session) {
      if (!inLogin) {
        router.replace('/login');
      }
      return;
    }

    if (session.role === 'collector' && !inCollector) {
      router.replace('/(collector)');
    } else if (session.role === 'farmer' && !inFarmer) {
      router.replace('/(farmer)');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthLoading, rootSegment, session]);

  if (isAuthLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-50">
        <ActivityIndicator size="large" color="#14532D" />
        <Text className="mt-3 text-sm font-bold text-slate-700">
          Loading Paddy Khata...
        </Text>
      </View>
    );
  }

  return <Slot />;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <DataProvider>
          <StatusBar style="dark" />
          <AuthGate />
        </DataProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
