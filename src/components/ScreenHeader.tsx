import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { SyncStatusBanner } from './SyncStatusBanner';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  rightSlot?: React.ReactNode;
}

export function ScreenHeader({
  title,
  subtitle,
  showBack = false,
  rightSlot,
}: ScreenHeaderProps) {
  const router = useRouter();

  return (
    <View className="border-b border-slate-200 bg-white px-4 py-3.5">
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-1 flex-row items-center">
          {showBack && (
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              className="mr-3 h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-slate-50"
            >
              <ArrowLeft size={20} color="#0F172A" />
            </Pressable>
          )}
          <View className="flex-1">
            <Text className="text-xl font-black text-slate-900" numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text className="text-xs font-semibold text-slate-600" numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
        </View>
        <View className="flex-row items-center gap-2">
          <SyncStatusBanner compact />
          {rightSlot}
        </View>
      </View>
    </View>
  );
}
