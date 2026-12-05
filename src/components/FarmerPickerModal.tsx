import { Plus, Search, Users, X } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Farmer } from '../types';
import { formatCurrency } from '../utils/currency';
import { farmerMatchesSearch, getFarmerDisplayNames } from '../utils/phone';

interface FarmerPickerModalProps {
  visible: boolean;
  farmers: Farmer[];
  currencySymbol: string;
  onSelect: (farmer: Farmer) => void;
  onClose: () => void;
  onQuickAddFarmer?: () => void;
}

export function FarmerPickerModal({
  visible,
  farmers,
  currencySymbol,
  onSelect,
  onClose,
  onQuickAddFarmer,
}: FarmerPickerModalProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    return farmers.filter((f) => farmerMatchesSearch(f, query));
  }, [farmers, query]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/50 md:items-center md:justify-center md:p-4">
        <View className="max-h-[85%] w-full rounded-t-3xl bg-white p-4 md:max-w-xl md:rounded-2xl">
          <View className="mb-3 flex-row items-center justify-between">
            <Text className="text-lg font-extrabold text-slate-900">Select Farmer Account</Text>
            <Pressable
              onPress={onClose}
              className="h-10 w-10 items-center justify-center rounded-full bg-slate-100"
            >
              <X size={20} color="#0F172A" />
            </Pressable>
          </View>

          <View className="mb-3 flex-row items-center rounded-xl border border-slate-300 bg-slate-50 px-3">
            <Search size={18} color="#64748B" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search primary/joint name, phone, village..."
              placeholderTextColor="#64748B"
              className="min-h-[48px] flex-1 px-2.5 text-base font-medium text-slate-900"
            />
          </View>

          {onQuickAddFarmer && (
            <Pressable
              onPress={() => {
                onClose();
                onQuickAddFarmer();
              }}
              className="mb-3 min-h-[48px] flex-row items-center justify-center rounded-xl border border-emerald-700 bg-emerald-50 px-4"
            >
              <Plus size={18} color="#14532D" />
              <Text className="ml-2 text-sm font-extrabold text-emerald-900">
                + Quick-Add New Farmer Account
              </Text>
            </Pressable>
          )}

          <FlatList
            data={filtered}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <View className="items-center py-8">
                <Text className="text-sm font-semibold text-slate-500">
                  No matching farmers found.
                </Text>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  onSelect(item);
                  setQuery('');
                  onClose();
                }}
                className="mb-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 active:bg-emerald-50"
              >
                <View className="flex-row items-start justify-between">
                  <View className="flex-1 pr-2">
                    <View className="flex-row flex-wrap items-center gap-1.5">
                      <Text className="text-base font-extrabold text-slate-900">
                        {getFarmerDisplayNames(item)}
                      </Text>
                      {item.account_type === 'joint' && (
                        <View className="flex-row items-center rounded-full bg-emerald-100 px-2 py-0.5">
                          <Users size={11} color="#14532D" />
                          <Text className="ml-1 text-[11px] font-bold text-emerald-900">
                            Joint
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text className="mt-0.5 text-xs font-semibold text-slate-600">
                      {item.primary_phone} • {item.address}
                    </Text>
                  </View>
                  <View className="items-end">
                    <Text className="text-[11px] font-bold uppercase text-slate-500">
                      Pending Adv.
                    </Text>
                    <Text
                      className={`text-sm font-extrabold ${
                        item.total_pending_advance > 0 ? 'text-amber-800' : 'text-emerald-800'
                      }`}
                    >
                      {formatCurrency(item.total_pending_advance, currencySymbol)}
                    </Text>
                  </View>
                </View>
              </Pressable>
            )}
          />
        </View>
      </View>
    </Modal>
  );
}
