import {
  FileSpreadsheet,
  FileText,
  LogOut,
  MapPin,
  Phone,
  RefreshCw,
  Users,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { StatCard } from '../../src/components/StatCard';
import { SyncStatusBanner } from '../../src/components/SyncStatusBanner';
import { useAuth } from '../../src/context/AuthContext';
import { useData } from '../../src/context/DataContext';
import {
  buildCombinedLedger,
  computeFarmerUnpaidHarvestDue,
  getPendingAdvanceBreakdown,
} from '../../src/utils/calculations';
import { formatCurrency, formatQuintals, formatWeightKg } from '../../src/utils/currency';
import { formatDateTime } from '../../src/utils/date';
import { exportMultiSheetReportExcel } from '../../src/utils/exportExcel';
import { exportFarmerStatementPdf } from '../../src/utils/exportPdf';
import { getFarmerAllContacts, getFarmerDisplayNames } from '../../src/utils/phone';

export default function FarmerPortalScreen() {
  const { session, logout } = useAuth();
  const {
    farmers,
    advances,
    procurements,
    settings,
    isRefreshing,
    pullToRefresh,
  } = useData();
  const sym = settings.currency_symbol || '₹';

  const [notice, setNotice] = useState<string | null>(null);

  const farmer = useMemo(
    () => farmers.find((f) => f.id === session?.farmerId) ?? farmers[0] ?? null,
    [farmers, session?.farmerId]
  );

  const farmerProcs = useMemo(
    () => (farmer ? procurements.filter((p) => p.farmer_id === farmer.id) : []),
    [farmer, procurements]
  );

  const farmerAdvances = useMemo(
    () => (farmer ? advances.filter((a) => a.farmer_id === farmer.id) : []),
    [advances, farmer]
  );

  const breakdown = useMemo(
    () => (farmer ? getPendingAdvanceBreakdown(farmer.id, advances) : null),
    [advances, farmer]
  );

  const ledger = useMemo(
    () => (farmer ? buildCombinedLedger(farmer.id, procurements, advances, sym) : []),
    [advances, farmer, procurements, sym]
  );

  if (!farmer || !breakdown) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-50 p-6">
        <Text className="mb-2 text-lg font-black text-slate-900">
          Loading Farmer Account...
        </Text>
        <Pressable
          onPress={logout}
          className="mt-4 rounded-xl bg-emerald-900 px-5 py-3"
        >
          <Text className="text-sm font-extrabold text-white">Back to Login</Text>
        </Pressable>
      </View>
    );
  }

  const contacts = getFarmerAllContacts(farmer);
  const totalNetKg = farmerProcs.reduce((s, p) => s + p.net_weight_kg, 0);
  const totalGrossValue = farmerProcs.reduce((s, p) => s + p.gross_earnings, 0);
  const totalCashReceived = farmerProcs.reduce((s, p) => s + p.cash_paid_now, 0);
  const unpaidHarvestDue = computeFarmerUnpaidHarvestDue(farmer.id, procurements);

  const handleDownloadPdf = async () => {
    try {
      await exportFarmerStatementPdf({
        farmer,
        procurements,
        advances,
        settings,
      });
      setNotice('Your Khata Statement PDF is ready.');
    } catch (err) {
      Alert.alert('PDF Error', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleDownloadExcel = async () => {
    try {
      const safeName = farmer.primary_name.replace(/[^a-z0-9]/gi, '_');
      const file = await exportMultiSheetReportExcel({
        farmers: [farmer],
        procurements: farmerProcs,
        advances: farmerAdvances,
        settings,
        filenamePrefix: `My_Khata_${safeName}`,
        rangeLabel: `Farmer Statement (${getFarmerDisplayNames(farmer)})`,
      });
      setNotice(`Excel downloaded: ${file}`);
    } catch (err) {
      Alert.alert('Excel Error', err instanceof Error ? err.message : 'Error');
    }
  };

  return (
    <View className="flex-1 bg-slate-50">
      {/* Read-Only Portal Header */}
      <View className="border-b border-slate-200 bg-white px-4 py-3.5">
        <View className="mx-auto flex-row w-full max-w-4xl items-center justify-between gap-2">
          <View className="flex-1">
            <Text className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
              {settings.business_name} • Read-Only Farmer Portal
            </Text>
            <Text className="text-lg font-black text-slate-900" numberOfLines={1}>
              {getFarmerDisplayNames(farmer)}
            </Text>
            {session?.matchedHolderName ? (
              <Text className="text-xs font-semibold text-slate-600">
                Signed in as: {session.matchedHolderName}
              </Text>
            ) : null}
          </View>
          <View className="flex-row items-center gap-2">
            <SyncStatusBanner compact />
            <Pressable
              onPress={pullToRefresh}
              className="h-10 w-10 items-center justify-center rounded-xl border border-slate-300 bg-slate-50"
            >
              <RefreshCw size={17} color="#0F172A" />
            </Pressable>
            <Pressable
              onPress={logout}
              className="h-10 flex-row items-center rounded-xl border border-red-200 bg-red-50 px-3"
            >
              <LogOut size={16} color="#991B1B" />
              <Text className="ml-1 text-xs font-extrabold text-red-900">Exit</Text>
            </Pressable>
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={pullToRefresh} />
        }
      >
        <View className="mx-auto w-full max-w-4xl gap-4">
          {notice && (
            <View className="rounded-xl border border-emerald-300 bg-emerald-50 p-3">
              <Text className="text-xs font-extrabold text-emerald-950">{notice}</Text>
            </View>
          )}

          {/* Account & Joint Holders Info */}
          <View className="rounded-2xl border border-slate-300 bg-white p-4">
            <View className="mb-2 flex-row flex-wrap items-center justify-between gap-2">
              <Text className="text-base font-black text-slate-900">
                Registered Account Details
              </Text>
              {farmer.account_type === 'joint' && (
                <View className="flex-row items-center rounded-full bg-emerald-100 px-3 py-1">
                  <Users size={13} color="#14532D" />
                  <Text className="ml-1.5 text-xs font-extrabold text-emerald-900">
                    Shared Joint Account
                  </Text>
                </View>
              )}
            </View>
            {contacts.map((c, idx) => (
              <View key={idx} className="mb-1 flex-row items-center">
                <Phone size={13} color="#15803D" />
                <Text className="ml-2 text-xs font-bold text-slate-800">
                  {c.name}: {c.phone}{' '}
                  <Text className="font-medium text-slate-500">({c.label})</Text>
                </Text>
              </View>
            ))}
            <View className="mt-1 flex-row items-start">
              <MapPin size={13} color="#64748B" style={{ marginTop: 2 }} />
              <Text className="ml-2 flex-1 text-xs font-medium text-slate-600">
                {farmer.address}
              </Text>
            </View>
          </View>

          {/* Summary Cards */}
          <View className="flex-row flex-wrap gap-3">
            <View className="min-w-[150px] flex-1">
              <StatCard
                label="Pending Advance Due"
                value={formatCurrency(breakdown.totalPending, sym)}
                subvalue={
                  breakdown.totalPending > 0
                    ? `${breakdown.openItems.length} open item(s)`
                    : 'No pending advance'
                }
                tone={breakdown.totalPending > 0 ? 'amber' : 'green'}
              />
            </View>
            <View className="min-w-[150px] flex-1">
              <StatCard
                label="Total Rice Delivered"
                value={formatWeightKg(totalNetKg)}
                subvalue={formatQuintals(totalNetKg)}
                tone="green"
              />
            </View>
            <View className="min-w-[150px] flex-1">
              <StatCard
                label="Total Harvest Value"
                value={formatCurrency(totalGrossValue, sym)}
                subvalue={`Cash received: ${formatCurrency(totalCashReceived, sym)}`}
                tone="slate"
              />
            </View>
          </View>

          {unpaidHarvestDue > 0 && (
            <View className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4">
              <Text className="text-xs font-extrabold uppercase text-emerald-900">
                Unpaid Harvest Balance Payable to You
              </Text>
              <Text className="mt-1 text-xl font-black text-emerald-950">
                {formatCurrency(unpaidHarvestDue, sym)}
              </Text>
            </View>
          )}

          {/* Export My Statements */}
          <View className="flex-row flex-wrap gap-3">
            <Pressable
              onPress={handleDownloadPdf}
              className="min-h-[52px] min-w-[160px] flex-1 flex-row items-center justify-center rounded-xl bg-emerald-900 px-4"
            >
              <FileText size={18} color="#FFFFFF" />
              <Text className="ml-2 text-sm font-extrabold text-white">
                Download My Statement (PDF)
              </Text>
            </Pressable>

            <Pressable
              onPress={handleDownloadExcel}
              className="min-h-[52px] min-w-[160px] flex-1 flex-row items-center justify-center rounded-xl border border-slate-300 bg-white px-4"
            >
              <FileSpreadsheet size={18} color="#14532D" />
              <Text className="ml-2 text-sm font-extrabold text-emerald-950">
                Export My Excel
              </Text>
            </Pressable>
          </View>

          {/* Pending Advances with Reasons */}
          <View className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
            <Text className="mb-2 text-xs font-black uppercase text-amber-950">
              Pending Advances & Reasons ({formatCurrency(breakdown.totalPending, sym)})
            </Text>
            {breakdown.openItems.length === 0 ? (
              <Text className="text-sm font-bold text-emerald-900">
                All advances are cleared.
              </Text>
            ) : (
              <View className="gap-2">
                {breakdown.openItems.map((item) => (
                  <View
                    key={item.advance.id}
                    className="flex-row items-start justify-between rounded-xl border border-amber-200 bg-white p-3"
                  >
                    <View className="flex-1 pr-2">
                      <Text className="text-sm font-black text-slate-900">
                        {item.advance.category}
                      </Text>
                      <Text className="text-xs font-semibold text-slate-700">
                        {item.advance.reason}
                      </Text>
                      <Text className="mt-1 text-[11px] font-bold text-slate-500">
                        {formatDateTime(item.advance.recorded_at)}
                      </Text>
                    </View>
                    <Text className="text-sm font-black text-amber-900">
                      {formatCurrency(item.remainingAmount, sym)}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Full Rice Deposit & Settlement History */}
          <View>
            <Text className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-600">
              Full Deposit & Settlement History ({ledger.length})
            </Text>
            <View className="gap-2.5">
              {ledger.map((entry) => (
                <View
                  key={entry.id}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5"
                >
                  <View className="flex-row items-start justify-between gap-2">
                    <View className="flex-1">
                      <Text className="text-sm font-black text-slate-900">
                        {entry.title}
                      </Text>
                      <Text className="mt-0.5 text-xs font-semibold text-slate-600">
                        {entry.subtitle}
                      </Text>
                      {entry.procurement && (
                        <Text className="mt-1 text-[11px] font-medium text-slate-500">
                          Packet Weights: [{entry.procurement.packet_weights.join(', ')}] kg
                        </Text>
                      )}
                      <Text className="mt-1 text-[11px] font-extrabold text-emerald-900">
                        {formatDateTime(entry.recorded_at)}
                      </Text>
                    </View>
                    <Text
                      className={`text-sm font-black ${
                        entry.kind === 'advance_debit'
                          ? 'text-amber-800'
                          : 'text-emerald-900'
                      }`}
                    >
                      {entry.kind === 'advance_debit'
                        ? '+'
                        : entry.kind === 'advance_credit'
                        ? '-'
                        : ''}
                      {formatCurrency(entry.amount, sym)}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
