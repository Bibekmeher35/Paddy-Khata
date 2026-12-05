import { useRouter } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowUpRight,
  FileSpreadsheet,
  LogOut,
  Plus,
  Scale,
  Settings,
  Wallet,
} from 'lucide-react-native';
import React, { useMemo } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { StatCard } from '../../src/components/StatCard';
import { useAuth } from '../../src/context/AuthContext';
import { useData } from '../../src/context/DataContext';
import { formatCurrency, formatQuintals, formatWeightKg } from '../../src/utils/currency';
import { formatDateTime, isSameLocalDay } from '../../src/utils/date';
import { getFarmerDisplayNames } from '../../src/utils/phone';

export default function CollectorDashboardScreen() {
  const router = useRouter();
  const { session, logout, isSupabaseEnabled } = useAuth();
  const {
    farmers,
    advances,
    procurements,
    settings,
    isRefreshing,
    pullToRefresh,
  } = useData();
  const sym = settings.currency_symbol || '₹';

  const farmerMap = useMemo(() => {
    const map = new Map(farmers.map((f) => [f.id, f]));
    return map;
  }, [farmers]);

  const stats = useMemo(() => {
    const todayProcs = procurements.filter((p) => isSameLocalDay(p.recorded_at));
    const todayBags = todayProcs.reduce((s, p) => s + p.total_bags, 0);
    const todayNetKg = todayProcs.reduce((s, p) => s + p.net_weight_kg, 0);
    const todayValue = todayProcs.reduce((s, p) => s + p.gross_earnings, 0);
    const totalValueAll = procurements.reduce((s, p) => s + p.gross_earnings, 0);
    const totalPendingAll = farmers.reduce(
      (s, f) => s + Math.max(0, f.total_pending_advance),
      0
    );
    return {
      todayBags,
      todayNetKg,
      todayValue,
      totalValueAll,
      totalPendingAll,
    };
  }, [farmers, procurements]);

  const recentFeed = useMemo(() => {
    type FeedItem = {
      id: string;
      recorded_at: string;
      kind: 'procurement' | 'advance_debit' | 'advance_credit';
      farmerId: string;
      farmerName: string;
      title: string;
      subtitle: string;
      amountText: string;
    };

    const items: FeedItem[] = [];

    procurements.forEach((p) => {
      const f = farmerMap.get(p.farmer_id);
      items.push({
        id: `p-${p.id}`,
        recorded_at: p.recorded_at,
        kind: 'procurement',
        farmerId: p.farmer_id,
        farmerName: f ? getFarmerDisplayNames(f) : 'Unknown Farmer',
        title: `Weigh-In: ${p.total_bags} bags (${formatWeightKg(p.net_weight_kg)})`,
        subtitle: `Deducted ${formatCurrency(p.advance_deducted, sym)} • Paid ${formatCurrency(
          p.cash_paid_now,
          sym
        )}`,
        amountText: formatCurrency(p.gross_earnings, sym),
      });
    });

    advances.forEach((a) => {
      if (a.procurement_id) return; // Already shown inside the weigh-in item
      const f = farmerMap.get(a.farmer_id);
      items.push({
        id: `a-${a.id}`,
        recorded_at: a.recorded_at,
        kind: a.type === 'debit' ? 'advance_debit' : 'advance_credit',
        farmerId: a.farmer_id,
        farmerName: f ? getFarmerDisplayNames(f) : 'Unknown Farmer',
        title:
          a.type === 'debit'
            ? `Advance: ${a.category}`
            : `Cash Repayment: ${a.category}`,
        subtitle: a.reason,
        amountText: `${a.type === 'debit' ? '+' : '-'}${formatCurrency(a.amount, sym)}`,
      });
    });

    return items
      .sort((a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime())
      .slice(0, 20);
  }, [advances, farmerMap, procurements, sym]);

  return (
    <View className="flex-1 bg-slate-50">
      <ScreenHeader
        title={settings.business_name}
        subtitle={`Collector: ${settings.collector_name}`}
        rightSlot={
          <View className="flex-row items-center gap-1.5">
            <Pressable
              onPress={() => router.push('/(collector)/settings')}
              accessibilityLabel="Business settings"
              className="h-10 w-10 items-center justify-center rounded-xl border border-slate-300 bg-slate-50"
            >
              <Settings size={18} color="#0F172A" />
            </Pressable>
            <Pressable
              onPress={logout}
              accessibilityLabel="Sign out"
              className="h-10 w-10 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 md:hidden"
            >
              <LogOut size={18} color="#991B1B" />
            </Pressable>
          </View>
        }
      />

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingBottom: 36 }}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={pullToRefresh} />
        }
      >
        <View className="mx-auto w-full max-w-5xl">
          {isSupabaseEnabled && session?.mode === 'local' && (
            <Pressable
              onPress={logout}
              className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-3.5"
            >
              <Text className="text-xs font-black text-amber-950">
                You are currently in Offline / Local Mode
              </Text>
              <Text className="mt-0.5 text-xs font-semibold text-amber-900">
                Cloud Supabase is configured. Tap here to sign out and sign in with your
                Collector email to sync live.
              </Text>
            </Pressable>
          )}
          {/* Summary Cards */}
          <Text className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-600">
            Live Summary
          </Text>
          <View className="mb-5 flex-row flex-wrap gap-3">
            <View className="min-w-[155px] flex-1">
              <StatCard
                label="Today's Total Bags"
                value={`${stats.todayBags} bags`}
                subvalue="Logged today"
                tone="green"
              />
            </View>
            <View className="min-w-[155px] flex-1">
              <StatCard
                label="Today's Weight"
                value={formatWeightKg(stats.todayNetKg)}
                subvalue={formatQuintals(stats.todayNetKg)}
                tone="green"
              />
            </View>
            <View className="min-w-[155px] flex-1">
              <StatCard
                label="Procurement Value"
                value={formatCurrency(stats.totalValueAll, sym)}
                subvalue={`Today: ${formatCurrency(stats.todayValue, sym)}`}
                tone="slate"
              />
            </View>
            <View className="min-w-[155px] flex-1">
              <StatCard
                label="Pending Advances"
                value={formatCurrency(stats.totalPendingAll, sym)}
                subvalue={`Across ${farmers.filter((f) => f.total_pending_advance > 0).length} farmer(s)`}
                tone="amber"
              />
            </View>
          </View>

          {/* Quick Actions */}
          <Text className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-600">
            Quick Actions
          </Text>
          <View className="mb-6 flex-row flex-wrap gap-3">
            <Pressable
              onPress={() => router.push('/(collector)/weigh-in')}
              className="min-h-[56px] min-w-[155px] flex-1 flex-row items-center justify-center rounded-2xl bg-emerald-900 px-4 py-3"
            >
              <Scale size={20} color="#FFFFFF" />
              <Text className="ml-2 text-sm font-extrabold text-white">+ New Weigh-In</Text>
            </Pressable>

            <Pressable
              onPress={() =>
                router.push({ pathname: '/(collector)/advances', params: { mode: 'debit' } })
              }
              className="min-h-[56px] min-w-[155px] flex-1 flex-row items-center justify-center rounded-2xl border-2 border-amber-700 bg-amber-50 px-4 py-3"
            >
              <Plus size={20} color="#78350F" />
              <Text className="ml-1.5 text-sm font-extrabold text-amber-950">
                + Give Advance
              </Text>
            </Pressable>

            <Pressable
              onPress={() =>
                router.push({ pathname: '/(collector)/advances', params: { mode: 'credit' } })
              }
              className="min-h-[56px] min-w-[155px] flex-1 flex-row items-center justify-center rounded-2xl border-2 border-emerald-800 bg-emerald-50 px-4 py-3"
            >
              <Wallet size={20} color="#14532D" />
              <Text className="ml-2 text-sm font-extrabold text-emerald-950">
                + Cash Settlement
              </Text>
            </Pressable>

            <Pressable
              onPress={() => router.push('/(collector)/reports')}
              className="min-h-[56px] min-w-[155px] flex-1 flex-row items-center justify-center rounded-2xl border border-slate-300 bg-white px-4 py-3"
            >
              <FileSpreadsheet size={20} color="#0F172A" />
              <Text className="ml-2 text-sm font-extrabold text-slate-900">
                Export Reports
              </Text>
            </Pressable>
          </View>

          {/* Recent Transactions Feed */}
          <View className="mb-2.5 flex-row items-center justify-between">
            <Text className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
              Recent Transactions (Date & Time Stamped)
            </Text>
            <Text className="text-xs font-bold text-slate-500">
              {recentFeed.length} shown
            </Text>
          </View>

          {recentFeed.length === 0 ? (
            <View className="items-center rounded-2xl border border-slate-300 bg-white p-8">
              <Text className="text-base font-extrabold text-slate-800">
                No transactions recorded yet
              </Text>
              <Text className="mt-1 text-center text-sm font-medium text-slate-500">
                Start by registering a farmer or logging your first paddy weigh-in.
              </Text>
            </View>
          ) : (
            <View className="gap-2.5">
              {recentFeed.map((item) => {
                const badgeBg =
                  item.kind === 'procurement'
                    ? 'bg-emerald-100'
                    : item.kind === 'advance_debit'
                    ? 'bg-amber-100'
                    : 'bg-sky-100';
                return (
                  <Pressable
                    key={item.id}
                    onPress={() =>
                      router.push({
                        pathname: '/(collector)/farmers/[id]',
                        params: { id: item.farmerId },
                      })
                    }
                    className="rounded-2xl border border-slate-200 bg-white p-3.5 active:bg-slate-50"
                  >
                    <View className="flex-row items-start justify-between gap-2">
                      <View className="flex-row flex-1 items-start">
                        <View
                          className={`mr-3 mt-0.5 h-10 w-10 items-center justify-center rounded-xl ${badgeBg}`}
                        >
                          {item.kind === 'procurement' ? (
                            <Scale size={18} color="#14532D" />
                          ) : item.kind === 'advance_debit' ? (
                            <ArrowUpRight size={18} color="#92400E" />
                          ) : (
                            <ArrowDownLeft size={18} color="#0369A1" />
                          )}
                        </View>
                        <View className="flex-1">
                          <Text className="text-sm font-black text-slate-900">
                            {item.farmerName}
                          </Text>
                          <Text className="text-xs font-bold text-emerald-900">
                            {item.title}
                          </Text>
                          <Text
                            className="mt-0.5 text-xs font-medium text-slate-600"
                            numberOfLines={2}
                          >
                            {item.subtitle}
                          </Text>
                          <Text className="mt-1 text-[11px] font-bold text-slate-500">
                            {formatDateTime(item.recorded_at)}
                          </Text>
                        </View>
                      </View>
                      <Text
                        className={`text-sm font-black ${
                          item.kind === 'advance_debit'
                            ? 'text-amber-800'
                            : 'text-emerald-900'
                        }`}
                      >
                        {item.amountText}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
