import { Redirect } from 'expo-router';
import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../src/context/AuthContext';

export default function IndexScreen() {
  const { session, isAuthLoading } = useAuth();

  if (isAuthLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-50">
        <ActivityIndicator size="large" color="#14532D" />
      </View>
    );
  }

  if (!session) {
    return <Redirect href="/login" />;
  }

  if (session.role === 'farmer') {
    return <Redirect href="/(farmer)" />;
  }

  return <Redirect href="/(collector)" />;
}
