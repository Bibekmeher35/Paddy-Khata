import { Cloud, CloudOff, HardDrive, RefreshCw } from 'lucide-react-native';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useData } from '../context/DataContext';

export function SyncStatusBanner({ compact = false }: { compact?: boolean }) {
  const { syncState, pendingQueueCount, syncNow } = useData();

  const config = (() => {
    switch (syncState) {
      case 'synced':
        return {
          bg: 'bg-emerald-50 border-emerald-300',
          text: 'text-emerald-900',
          label: 'Synced',
          icon: <Cloud size={15} color="#14532D" />,
        };
      case 'syncing':
        return {
          bg: 'bg-sky-50 border-sky-300',
          text: 'text-sky-900',
          label: 'Syncing...',
          icon: <RefreshCw size={15} color="#0C4A6E" />,
        };
      case 'offline_pending':
        return {
          bg: 'bg-amber-50 border-amber-400',
          text: 'text-amber-900',
          label:
            pendingQueueCount > 0
              ? `Offline - Pending Sync (${pendingQueueCount})`
              : 'Offline - Pending Sync',
          icon: <CloudOff size={15} color="#78350F" />,
        };
      default:
        return {
          bg: 'bg-slate-100 border-slate-300',
          text: 'text-slate-700',
          label: 'Local Mode',
          icon: <HardDrive size={15} color="#334155" />,
        };
    }
  })();

  return (
    <Pressable
      onPress={() => {
        syncNow();
      }}
      accessibilityRole="button"
      accessibilityLabel={`Sync status: ${config.label}. Tap to refresh.`}
      className={`flex-row items-center rounded-full border ${config.bg} ${
        compact ? 'px-2.5 py-1' : 'px-3 py-1.5'
      }`}
    >
      <View className="mr-1.5">{config.icon}</View>
      <Text className={`text-xs font-bold ${config.text}`}>{config.label}</Text>
    </Pressable>
  );
}
