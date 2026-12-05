import React from 'react';
import { Text, View } from 'react-native';

interface StatCardProps {
  label: string;
  value: string;
  subvalue?: string;
  tone?: 'green' | 'amber' | 'slate';
}

export function StatCard({ label, value, subvalue, tone = 'slate' }: StatCardProps) {
  const styles = {
    green: 'border-emerald-300 bg-emerald-50',
    amber: 'border-amber-300 bg-amber-50',
    slate: 'border-slate-300 bg-white',
  }[tone];

  const valColor = {
    green: 'text-emerald-950',
    amber: 'text-amber-950',
    slate: 'text-slate-900',
  }[tone];

  return (
    <View className={`rounded-2xl border p-4 ${styles}`}>
      <Text className="text-xs font-extrabold uppercase tracking-wide text-slate-600">
        {label}
      </Text>
      <Text className={`mt-1.5 text-xl font-black ${valColor}`}>{value}</Text>
      {subvalue ? (
        <Text className="mt-0.5 text-xs font-bold text-slate-600">{subvalue}</Text>
      ) : null}
    </View>
  );
}
