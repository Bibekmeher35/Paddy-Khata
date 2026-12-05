import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Edit3,
  FileSpreadsheet,
  FileText,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Scale,
  Trash2,
  Users,
  Wallet,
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
import { ConfirmDialog } from '../../../src/components/ConfirmDialog';
import { JointHolderPickerModal } from '../../../src/components/JointHolderPickerModal';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import { StatCard } from '../../../src/components/StatCard';
import { useData } from '../../../src/context/DataContext';
import {
  buildCombinedLedger,
  computeFarmerUnpaidHarvestDue,
  getPendingAdvanceBreakdown,
} from '../../../src/utils/calculations';
import { formatCurrency, formatQuintals, formatWeightKg } from '../../../src/utils/currency';
import { formatDateTime } from '../../../src/utils/date';
import { exportMultiSheetReportExcel } from '../../../src/utils/exportExcel';
import { exportFarmerStatementPdf } from '../../../src/utils/exportPdf';
import {
  buildFarmerStatementMessage,
  openSmsMessage,
  openWhatsAppMessage,
} from '../../../src/utils/messaging';
import {
  FarmerContactOption,
  getFarmerAllContacts,
  getFarmerDisplayNames,
} from '../../../src/utils/phone';

export default function FarmerDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const {
    farmers,
    advances,
    procurements,
    settings,
    isRefreshing,
    pullToRefresh,
    removeFarmer,
    removeAdvance,
    removeProcurement,
  } = useData();
  const sym = settings.currency_symbol || '₹';

  const farmer = farmers.find((f) => f.id === id);

  const [msgModalOpen, setMsgModalOpen] = useState(false);
  const [deleteFarmerOpen, setDeleteFarmerOpen] = useState(false);
  const [deleteEntry, setDeleteEntry] = useState<{
    kind: 'procurement' | 'advance';
    id: string;
    label: string;
  } | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const farmerProcurements = useMemo(
    () => procurements.filter((p) => p.farmer_id === id),
    [id, procurements]
  );

  const farmerAdvances = useMemo(
    () => advances.filter((a) => a.farmer_id === id),
    [advances, id]
  );

  const breakdown = useMemo(
    () => (id ? getPendingAdvanceBreakdown(id, advances) : null),
    [advances, id]
  );

  const ledger = useMemo(
    () => (id ? buildCombinedLedger(id, procurements, advances, sym) : []),
    [advances, id, procurements, sym]
  );

  if (!farmer || !breakdown) {
    return (
      <View className="flex-1 bg-slate-50">
        <ScreenHeader title="Farmer Not Found" showBack />
        <View className="flex-1 items-center justify-center p-6">
          <Text className="text-base font-bold text-slate-700">
            This farmer account may have been deleted.
          </Text>
        </View>
      </View>
    );
  }

  const contacts = getFarmerAllContacts(farmer);
  const totalNetKg = farmerProcurements.reduce((s, p) => s + p.net_weight_kg, 0);
  const totalGrossValue = farmerProcurements.reduce((s, p) => s + p.gross_earnings, 0);
  const unpaidHarvestDue = computeFarmerUnpaidHarvestDue(farmer.id, procurements);

  const handleSendMessage = async (
    contact: FarmerContactOption,
    channel: 'whatsapp' | 'sms'
  ) => {
    setMsgModalOpen(false);
    const msg = buildFarmerStatementMessage({
      farmer,
      advances,
      procurements,
      settings,
      recipientName: contact.name,
    });
    try {
      if (channel === 'whatsapp') {
        await openWhatsAppMessage(contact.phone, msg);
      } else {
        await openSmsMessage(contact.phone, msg);
      }
    } catch (err) {
      Alert.alert(
        'Messaging Error',
        err instanceof Error ? err.message : 'Could not open messaging app.'
      );
    }
  };

  const handleExportPdf = async () => {
    try {
      await exportFarmerStatementPdf({
        farmer,
        procurements,
        advances,
        settings,
      });
      setStatusNotice('Farmer PDF statement prepared.');
    } catch (err) {
      Alert.alert('PDF Export Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleExportExcel = async () => {
    try {
      const safeName = farmer.primary_name.replace(/[^a-z0-9]/gi, '_');
      const file = await exportMultiSheetReportExcel({
        farmers: [farmer],
        procurements: farmerProcurements,
        advances: farmerAdvances,
        settings,
        filenamePrefix: `Khata_${safeName}`,
        rangeLabel: `Account: ${getFarmerDisplayNames(farmer)}`,
      });
      setStatusNotice(`Excel exported: ${file}`);
    } catch (err) {
      Alert.alert('Excel Export Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  return (
    <View className="flex-1 bg-slate-50">
      <ScreenHeader
        title={getFarmerDisplayNames(farmer)}
        subtitle={farmer.account_type === 'joint' ? 'Joint Farmer Khata' : 'Individual Khata'}
        showBack
        rightSlot={
          <View className="flex-row gap-1.5">
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/(collector)/farmers/form',
                  params: { id: farmer.id },
                })
              }
              className="h-10 w-10 items-center justify-center rounded-xl border border-slate-300 bg-slate-50"
            >
              <Edit3 size={17} color="#0F172A" />
            </Pressable>
            <Pressable
              onPress={() => setDeleteFarmerOpen(true)}
              className="h-10 w-10 items-center justify-center rounded-xl border border-red-200 bg-red-50"
            >
              <Trash2 size={17} color="#991B1B" />
            </Pressable>
          </View>
        }
      />

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={pullToRefresh} />
        }
      >
        <View className="mx-auto w-full max-w-4xl">
          {statusNotice && (
            <View className="mb-3 rounded-xl border border-emerald-300 bg-emerald-50 p-3">
              <Text className="text-xs font-extrabold text-emerald-950">{statusNotice}</Text>
            </View>
          )}

          {/* Profile Card */}
          <View className="mb-4 rounded-2xl border border-slate-300 bg-white p-4">
            <View className="mb-2 flex-row flex-wrap items-center justify-between gap-2">
              <Text className="text-lg font-black text-slate-900">
                {getFarmerDisplayNames(farmer)}
              </Text>
              {farmer.account_type === 'joint' && (
                <View className="flex-row items-center rounded-full bg-emerald-100 px-3 py-1">
                  <Users size={13} color="#14532D" />
                  <Text className="ml-1.5 text-xs font-extrabold text-emerald-900">
                    Joint Account ({contacts.length} Holders)
                  </Text>
                </View>
              )}
            </View>

            <View className="mb-2 gap-1.5">
              {contacts.map((c, idx) => (
                <View key={idx} className="flex-row items-center">
                  <Phone size={14} color="#15803D" />
                  <Text className="ml-2 text-sm font-bold text-slate-800">
                    {c.name}:{' '}
                    <Text className="text-emerald-900">{c.phone}</Text>{' '}
                    <Text className="text-xs font-semibold text-slate-500">
                      ({c.label})
                    </Text>
                  </Text>
                </View>
              ))}
              {farmer.email ? (
                <View className="flex-row items-center">
                  <Mail size={14} color="#475569" />
                  <Text className="ml-2 text-sm font-semibold text-slate-700">
                    {farmer.email}
                  </Text>
                </View>
              ) : null}
              <View className="flex-row items-start">
                <MapPin size={14} color="#475569" style={{ marginTop: 2 }} />
                <Text className="ml-2 flex-1 text-sm font-medium text-slate-700">
                  {farmer.address}
                </Text>
              </View>
            </View>

            {farmer.notes ? (
              <Text className="mt-1 rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700">
                Note: {farmer.notes}
              </Text>
            ) : null}
          </View>

          {/* Summary KPIs */}
          <View className="mb-4 flex-row flex-wrap gap-3">
            <View className="min-w-[150px] flex-1">
              <StatCard
                label="Pending Advance Due"
                value={formatCurrency(breakdown.totalPending, sym)}
                subvalue={
                  breakdown.totalPending > 0
                    ? `${breakdown.openItems.length} open item(s)`
                    : 'Cleared'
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
                subvalue={
                  unpaidHarvestDue > 0
                    ? `Payable due: ${formatCurrency(unpaidHarvestDue, sym)}`
                    : `${farmerProcurements.length} weigh-in(s)`
                }
                tone="slate"
              />
            </View>
          </View>

          {/* Primary Actions */}
          <View className="mb-4 gap-2.5">
            <Pressable
              onPress={() => setMsgModalOpen(true)}
              className="min-h-[54px] flex-row items-center justify-center rounded-2xl bg-emerald-900 px-4"
            >
              <MessageSquare size={20} color="#FFFFFF" />
              <Text className="ml-2 text-base font-extrabold text-white">
                Send Reminder / Statement (WhatsApp or SMS)
              </Text>
            </Pressable>

            <View className="flex-row flex-wrap gap-2.5">
              <Pressable
                onPress={handleExportPdf}
                className="min-h-[48px] min-w-[160px] flex-1 flex-row items-center justify-center rounded-xl border border-slate-300 bg-white px-3"
              >
                <FileText size={17} color="#0F172A" />
                <Text className="ml-2 text-xs font-extrabold text-slate-900">
                  Download Statement (PDF)
                </Text>
              </Pressable>

              <Pressable
                onPress={handleExportExcel}
                className="min-h-[48px] min-w-[160px] flex-1 flex-row items-center justify-center rounded-xl border border-slate-300 bg-white px-3"
              >
                <FileSpreadsheet size={17} color="#14532D" />
                <Text className="ml-2 text-xs font-extrabold text-emerald-950">
                  Export Farmer Excel
                </Text>
              </Pressable>
            </View>

            <View className="flex-row flex-wrap gap-2.5">
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/(collector)/weigh-in',
                    params: { farmerId: farmer.id },
                  })
                }
                className="min-h-[48px] min-w-[150px] flex-1 flex-row items-center justify-center rounded-xl border-2 border-emerald-800 bg-emerald-50 px-3"
              >
                <Scale size={17} color="#14532D" />
                <Text className="ml-2 text-xs font-extrabold text-emerald-950">
                  + Log Rice Weigh-In
                </Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/(collector)/advances',
                    params: { farmerId: farmer.id },
                  })
                }
                className="min-h-[48px] min-w-[150px] flex-1 flex-row items-center justify-center rounded-xl border-2 border-amber-700 bg-amber-50 px-3"
              >
                <Wallet size={17} color="#78350F" />
                <Text className="ml-2 text-xs font-extrabold text-amber-950">
                  + Advance / Cash Entry
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Itemized Open Advances */}
          {breakdown.openItems.length > 0 && (
            <View className="mb-5 rounded-2xl border border-amber-300 bg-amber-50 p-4">
              <Text className="mb-2 text-xs font-black uppercase tracking-wide text-amber-950">
                Open Pending Advance Reasons ({formatCurrency(breakdown.totalPending, sym)})
              </Text>
              {breakdown.openItems.map((item) => (
                <View
                  key={item.advance.id}
                  className="mb-2 flex-row items-start justify-between border-b border-amber-200 pb-2 last:mb-0 last:border-b-0 last:pb-0"
                >
                  <View className="flex-1 pr-2">
                    <Text className="text-sm font-extrabold text-slate-900">
                      {item.advance.category} — {item.advance.reason}
                    </Text>
                    <Text className="text-[11px] font-bold text-slate-600">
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

          {/* Full Chronological Ledger */}
          <Text className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-600">
            Full Chronological Khata Ledger ({ledger.length} Entries)
          </Text>

          {ledger.length === 0 ? (
            <View className="items-center rounded-2xl border border-slate-300 bg-white p-6">
              <Text className="text-sm font-bold text-slate-500">
                No transactions recorded for this farmer yet.
              </Text>
            </View>
          ) : (
            <View className="gap-2.5">
              {ledger.map((entry) => {
                const isProc = entry.kind === 'procurement';
                const isDebit = entry.kind === 'advance_debit';
                return (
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
                            Bags: [{entry.procurement.packet_weights.join(', ')}] kg
                          </Text>
                        )}
                        <Text className="mt-1 text-[11px] font-extrabold text-emerald-900">
                          {formatDateTime(entry.recorded_at)}
                        </Text>
                      </View>

                      <View className="items-end">
                        <Text
                          className={`text-sm font-black ${
                            isDebit ? 'text-amber-800' : 'text-emerald-900'
                          }`}
                        >
                          {isDebit ? '+' : isProc ? '' : '-'}
                          {formatCurrency(entry.amount, sym)}
                        </Text>

                        {/* Allow deleting standalone advances or procurements (not auto-linked advance credit) */}
                        {(!entry.advance?.procurement_id) && (
                          <Pressable
                            onPress={() => {
                              if (entry.procurement) {
                                setDeleteEntry({
                                  kind: 'procurement',
                                  id: entry.procurement.id,
                                  label: entry.title,
                                });
                              } else if (entry.advance) {
                                setDeleteEntry({
                                  kind: 'advance',
                                  id: entry.advance.id,
                                  label: entry.title,
                                });
                              }
                            }}
                            className="mt-2 rounded-lg bg-red-50 px-2 py-1"
                          >
                            <Text className="text-[11px] font-bold text-red-800">Delete</Text>
                          </Pressable>
                        )}
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      <JointHolderPickerModal
        visible={msgModalOpen}
        farmer={farmer}
        title="Send Khata Statement"
        onSelectChannel={handleSendMessage}
        onClose={() => setMsgModalOpen(false)}
      />

      <ConfirmDialog
        visible={deleteFarmerOpen}
        title="Delete Farmer Account?"
        message={`This will permanently remove ${getFarmerDisplayNames(
          farmer
        )} and all their weigh-in and advance records.`}
        confirmLabel="Delete Farmer"
        onCancel={() => setDeleteFarmerOpen(false)}
        onConfirm={async () => {
          setDeleteFarmerOpen(false);
          await removeFarmer(farmer.id);
          router.replace('/(collector)/farmers');
        }}
      />

      <ConfirmDialog
        visible={Boolean(deleteEntry)}
        title="Delete Transaction?"
        message={`Are you sure you want to delete "${deleteEntry?.label}"? Farmer balances will be recalculated automatically.`}
        confirmLabel="Delete"
        onCancel={() => setDeleteEntry(null)}
        onConfirm={async () => {
          const target = deleteEntry;
          setDeleteEntry(null);
          if (!target) return;
          if (target.kind === 'procurement') {
            await removeProcurement(target.id);
          } else {
            await removeAdvance(target.id);
          }
        }}
      />
    </View>
  );
}
