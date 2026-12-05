import DateTimePicker, {
  DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { Calendar, Clock, RotateCcw } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import {
  combineLocalDateAndTime,
  formatDateTime,
  toLocalDateInput,
  toLocalTimeInput,
} from '../utils/date';

interface DateTimeFieldProps {
  label?: string;
  valueIso: string;
  onChangeIso: (nextIso: string) => void;
}

export function DateTimeField({
  label = 'Date & Time',
  valueIso,
  onChangeIso,
}: DateTimeFieldProps) {
  const [dateStr, setDateStr] = useState(() => toLocalDateInput(valueIso));
  const [timeStr, setTimeStr] = useState(() => toLocalTimeInput(valueIso));
  const [nativePickerMode, setNativePickerMode] = useState<'date' | 'time' | null>(null);

  useEffect(() => {
    setDateStr(toLocalDateInput(valueIso));
    setTimeStr(toLocalTimeInput(valueIso));
  }, [valueIso]);

  const applyDateAndTime = (nextDate: string, nextTime: string) => {
    setDateStr(nextDate);
    setTimeStr(nextTime);
    const combined = combineLocalDateAndTime(nextDate, nextTime);
    if (combined) {
      onChangeIso(combined);
    }
  };

  const handleNativeChange = (event: DateTimePickerEvent, selected?: Date) => {
    const mode = nativePickerMode;
    if (Platform.OS === 'android') {
      setNativePickerMode(null);
    }
    if (event.type === 'dismissed' || !selected) return;

    const current = new Date(valueIso);
    const base = Number.isNaN(current.getTime()) ? new Date() : current;

    if (mode === 'date') {
      base.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
    } else if (mode === 'time') {
      base.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
    }
    onChangeIso(base.toISOString());
    if (Platform.OS === 'ios') {
      setNativePickerMode(null);
    }
  };

  const parsedDate = new Date(valueIso);
  const safeDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

  return (
    <View className="rounded-xl border border-slate-300 bg-white p-3">
      <View className="mb-2 flex-row items-center justify-between">
        <Text className="text-xs font-bold uppercase tracking-wide text-slate-600">
          {label}
        </Text>
        <Pressable
          onPress={() => onChangeIso(new Date().toISOString())}
          className="flex-row items-center rounded-lg bg-emerald-50 px-2.5 py-1 border border-emerald-200"
        >
          <RotateCcw size={13} color="#14532D" />
          <Text className="ml-1 text-xs font-bold text-emerald-900">Set Now</Text>
        </Pressable>
      </View>

      <Text className="mb-2.5 text-sm font-bold text-slate-900">
        {formatDateTime(safeDate)}
      </Text>

      {Platform.OS === 'web' ? (
        <View className="flex-row gap-2">
          <View className="flex-1">
            <Text className="mb-1 text-xs font-semibold text-slate-500">
              Date (YYYY-MM-DD)
            </Text>
            <TextInput
              value={dateStr}
              onChangeText={(txt) => applyDateAndTime(txt, timeStr)}
              placeholder="2026-12-05"
              className="min-h-[44px] rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-semibold text-slate-900"
            />
          </View>
          <View className="flex-1">
            <Text className="mb-1 text-xs font-semibold text-slate-500">
              Time (24h HH:MM)
            </Text>
            <TextInput
              value={timeStr}
              onChangeText={(txt) => applyDateAndTime(dateStr, txt)}
              placeholder="16:30"
              className="min-h-[44px] rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-semibold text-slate-900"
            />
          </View>
        </View>
      ) : (
        <View className="flex-row gap-2">
          <Pressable
            onPress={() => setNativePickerMode('date')}
            className="min-h-[46px] flex-1 flex-row items-center justify-center rounded-lg border border-slate-300 bg-slate-50 px-3"
          >
            <Calendar size={16} color="#14532D" />
            <Text className="ml-2 text-sm font-bold text-slate-800">{dateStr}</Text>
          </Pressable>
          <Pressable
            onPress={() => setNativePickerMode('time')}
            className="min-h-[46px] flex-1 flex-row items-center justify-center rounded-lg border border-slate-300 bg-slate-50 px-3"
          >
            <Clock size={16} color="#14532D" />
            <Text className="ml-2 text-sm font-bold text-slate-800">{timeStr}</Text>
          </Pressable>
        </View>
      )}

      {Platform.OS !== 'web' && nativePickerMode && (
        <DateTimePicker
          value={safeDate}
          mode={nativePickerMode}
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={handleNativeChange}
        />
      )}
    </View>
  );
}
