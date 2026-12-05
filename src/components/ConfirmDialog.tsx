import { AlertTriangle } from 'lucide-react-native';
import React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  destructive = true,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View className="flex-1 items-center justify-center bg-black/55 p-4">
        <View className="w-full max-w-sm rounded-2xl bg-white p-5">
          <View className="mb-2 flex-row items-center">
            <AlertTriangle size={22} color={destructive ? '#991B1B' : '#14532D'} />
            <Text className="ml-2 text-lg font-extrabold text-slate-900">{title}</Text>
          </View>
          <Text className="mb-5 text-sm font-medium leading-5 text-slate-700">
            {message}
          </Text>
          <View className="flex-row gap-3">
            <Pressable
              onPress={onCancel}
              className="min-h-[48px] flex-1 items-center justify-center rounded-xl border border-slate-300 bg-slate-100"
            >
              <Text className="text-sm font-extrabold text-slate-800">Cancel</Text>
            </Pressable>
            <Pressable
              onPress={onConfirm}
              className={`min-h-[48px] flex-1 items-center justify-center rounded-xl ${
                destructive ? 'bg-red-700' : 'bg-emerald-800'
              }`}
            >
              <Text className="text-sm font-extrabold text-white">{confirmLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
