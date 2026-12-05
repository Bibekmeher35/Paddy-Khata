import { useRouter } from 'expo-router';
import { ChevronRight, MapPin, Phone, Plus, Search, Users } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import { useData } from '../../../src/context/DataContext';
import { formatCurrency } from '../../../src/utils/currency';
import {
  farmerMatchesSearch,
  getFarmerDisplayNames,
} from '../../../src/utils/phone';

type DirectoryFilter = 'all' | 'pending' | 'cleared' | 'joint';

export default function FarmersDirectoryScreen() {
  const router = useRouter();
  const { farmers, settings, isRefreshing, pullToRefresh } = useData();
  const sym = settings.currency_symbol || '₹';

  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<DirectoryFilter>('all');

  const filteredFarmers = useMemo(() => {
    return farmers.filter((f) => {
      if (!farmerMatchesSearch(f, searchQuery)) return false;
      if (filter === 'pending') return f.total_pending_advance > 0;
      if (filter === 'cleared') return f.total_pending_advance <= 0;
      if (filter === 'joint') return f.account_type === 'joint';
      return true;
    });
  }, [farmers, filter, searchQuery]);

  const filterChips: { id: DirectoryFilter; label: string }[] = [
    { id: 'all', label: `All (${farmers.length})` },
    {
      id: 'pending',
      label: `Has Pending Dues (${farmers.filter((f) => f.total_pending_advance > 0).length})`,
    },
    {
      id: 'cleared',
      label: `Cleared (${farmers.filter((f) => f.total_pending_advance <= 0).length})`,
    },
    {
      id: 'joint',
      label: `Joint Accounts (${farmers.filter((f) => f.account_type === 'joint').length})`,
    },
  ];

  return (
    <View className="flex-1 bg-slate-50">
      <ScreenHeader
        title="Farmers Directory (Khata)"
        subtitle={`${farmers.length} registered accounts`}
        rightSlot={
          <Pressable
            onPress={() => router.push('/(collector)/farmers/form')}
            className="min-h-[40px] flex-row items-center rounded-xl bg-emerald-900 px-3"
          >
            <Plus size={16} color="#FFFFFF" />
            <Text className="ml-1 text-xs font-extrabold text-white">Add Farmer</Text>
          </Pressable>
        }
      />

      <View className="mx-auto w-full max-w-5xl flex-1 px-4 pt-3">
        {/* Search Input */}
        <View className="mb-3 flex-row items-center rounded-2xl border border-slate-300 bg-white px-3.5">
          <Search size={18} color="#64748B" />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search primary/joint name, phone, village..."
            placeholderTextColor="#94A3B8"
            className="min-h-[50px] flex-1 px-2.5 text-base font-medium text-slate-900"
          />
        </View>

        {/* Filter Chips */}
        <View className="mb-3 flex-row flex-wrap gap-2">
          {filterChips.map((chip) => {
            const active = filter === chip.id;
            return (
              <Pressable
                key={chip.id}
                onPress={() => setFilter(chip.id)}
                className={`min-h-[38px] justify-center rounded-full border px-3.5 py-1.5 ${
                  active
                    ? 'border-emerald-900 bg-emerald-900'
                    : 'border-slate-300 bg-white'
                }`}
              >
                <Text
                  className={`text-xs font-extrabold ${
                    active ? 'text-white' : 'text-slate-700'
                  }`}
                >
                  {chip.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <FlatList
          data={filteredFarmers}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: 32 }}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={pullToRefresh} />
          }
          ListEmptyComponent={
            <View className="mt-4 items-center rounded-2xl border border-slate-300 bg-white p-8">
              <Text className="text-base font-extrabold text-slate-800">
                No matching farmer accounts
              </Text>
              <Text className="mt-1 text-center text-sm font-medium text-slate-500">
                Tap &quot;Add Farmer&quot; above to register an Individual or Joint account.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/(collector)/farmers/[id]',
                  params: { id: item.id },
                })
              }
              className="mb-2.5 rounded-2xl border border-slate-200 bg-white p-4 active:bg-slate-50"
            >
              <View className="flex-row items-start justify-between gap-2">
                <View className="flex-1">
                  <View className="flex-row flex-wrap items-center gap-2">
                    <Text className="text-base font-black text-slate-900">
                      {getFarmerDisplayNames(item)}
                    </Text>
                    {item.account_type === 'joint' && (
                      <View className="flex-row items-center rounded-full bg-emerald-100 px-2.5 py-0.5">
                        <Users size={12} color="#14532D" />
                        <Text className="ml-1 text-[11px] font-extrabold text-emerald-900">
                          Joint ({1 + item.joint_holders.length})
                        </Text>
                      </View>
                    )}
                  </View>

                  <View className="mt-1.5 flex-row items-center">
                    <Phone size={13} color="#475569" />
                    <Text className="ml-1.5 text-xs font-bold text-slate-700">
                      {item.primary_phone}
                      {item.account_type === 'joint' && item.joint_holders.length > 0
                        ? ` (+${item.joint_holders.length} joint)`
                        : ''}
                    </Text>
                  </View>

                  <View className="mt-1 flex-row items-center">
                    <MapPin size={13} color="#64748B" />
                    <Text className="ml-1.5 flex-1 text-xs font-medium text-slate-600">
                      {item.address}
                    </Text>
                  </View>
                </View>

                <View className="items-end">
                  <Text className="text-[11px] font-bold uppercase text-slate-500">
                    Pending Adv.
                  </Text>
                  <Text
                    className={`mt-0.5 text-base font-black ${
                      item.total_pending_advance > 0
                        ? 'text-amber-800'
                        : 'text-emerald-800'
                    }`}
                  >
                    {formatCurrency(item.total_pending_advance, sym)}
                  </Text>
                  <ChevronRight size={18} color="#94A3B8" style={{ marginTop: 4 }} />
                </View>
              </View>
            </Pressable>
          )}
        />
      </View>
    </View>
  );
}
