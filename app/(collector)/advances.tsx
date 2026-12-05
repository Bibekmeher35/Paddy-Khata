import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowUpRight,
  MessageSquare,
  Plus,
  UserCheck,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ConfirmDialog } from '../../src/components/ConfirmDialog';
import { DateTimeField } from '../../src/components/DateTimeField';
import { FarmerPickerModal } from '../../src/components/FarmerPickerModal';
import { JointHolderPickerModal } from '../../src/components/JointHolderPickerModal';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { ADVANCE_CATEGORIES } from '../../src/constants/theme';
import { useData } from '../../src/context/DataContext';
import { AdvanceCategory, AdvanceType, Farmer } from '../../src/types';
import { formatCurrency } from '../../src/utils/currency';
import { formatDateTime } from '../../src/utils/date';
import {
  buildFarmerStatementMessage,
  openSmsMessage,
  openWhatsAppMessage,
} from '../../src/utils/messaging';
import { FarmerContactOption, getFarmerDisplayNames } from '../../src/utils/phone';

export default function AdvancesLedgerScreen() {
  const router = useRouter();
  const { mode: paramMode, farmerId: paramFarmerId } = useLocalSearchParams<{
    mode?: string;
    farmerId?: string;
  }>();

  const {
    farmers,
    advances,
    procurements,
    settings,
    isRefreshing,
    pullToRefresh,
    recordAdvance,
    removeAdvance,
  } = useData();
  const sym = settings.currency_symbol || '₹';

  const [entryType, setEntryType] = useState<AdvanceType>(
    paramMode === 'credit' ? 'credit' : 'debit'
  );
  const [selectedFarmer, setSelectedFarmer] = useState<Farmer | null>(null);
  const [farmerModalOpen, setFarmerModalOpen] = useState(false);
  const [recordedAtIso, setRecordedAtIso] = useState(() => new Date().toISOString());
  const [category, setCategory] = useState<AdvanceCategory>('Fertilizer');
  const [amountText, setAmountText] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [notifyFarmer, setNotifyFarmer] = useState<Farmer | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (paramMode === 'credit') {
      setEntryType('credit');
      setCategory('Cash Advance');
    } else if (paramMode === 'debit') {
      setEntryType('debit');
    }
  }, [paramMode]);

  useEffect(() => {
    if (paramFarmerId) {
      const f = farmers.find((item) => item.id === paramFarmerId);
      if (f) setSelectedFarmer(f);
    } else if (selectedFarmer) {
      const updated = farmers.find((item) => item.id === selectedFarmer.id);
      if (updated) setSelectedFarmer(updated);
    }
  }, [farmers, paramFarmerId, selectedFarmer?.id]);

  const farmerMap = useMemo(() => new Map(farmers.map((f) => [f.id, f])), [farmers]);

  const overdueFarmers = useMemo(
    () =>
      farmers
        .filter((f) => f.total_pending_advance > 0)
        .sort((a, b) => b.total_pending_advance - a.total_pending_advance),
    [farmers]
  );

  const handleSaveEntry = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!selectedFarmer) {
      setErrorMsg('Please select a farmer account.');
      return;
    }
    const amt = parseFloat(amountText);
    if (!Number.isFinite(amt) || amt <= 0) {
      setErrorMsg('Please enter an amount greater than 0.');
      return;
    }
    if (!reason.trim()) {
      setErrorMsg('Please enter a clear reason or cash settlement note.');
      return;
    }

    setSaving(true);
    try {
      await recordAdvance({
        farmer_id: selectedFarmer.id,
        recorded_at: recordedAtIso,
        amount: amt,
        category,
        reason: reason.trim(),
        type: entryType,
      });
      setAmountText('');
      setReason('');
      setRecordedAtIso(new Date().toISOString());
      setSuccessMsg(
        entryType === 'debit'
          ? `Recorded ${formatCurrency(amt, sym)} advance for ${getFarmerDisplayNames(selectedFarmer)}.`
          : `Recorded ${formatCurrency(amt, sym)} cash repayment from ${getFarmerDisplayNames(selectedFarmer)}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to record entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendReminder = async (
    contact: FarmerContactOption,
    channel: 'whatsapp' | 'sms'
  ) => {
    if (!notifyFarmer) return;
    const target = notifyFarmer;
    setNotifyFarmer(null);
    const msg = buildFarmerStatementMessage({
      farmer: target,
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
        err instanceof Error ? err.message : 'Could not open WhatsApp/SMS.'
      );
    }
  };

  return (
    <View className="flex-1 bg-slate-50">
      <ScreenHeader
        title="Advances & Cash Ledger"
        subtitle="Pre-harvest resources & cash repayments"
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 44 }}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={pullToRefresh} />
          }
        >
          <View className="mx-auto w-full max-w-4xl gap-5">
            {/* Entry Form Card */}
            <View className="rounded-2xl border border-slate-300 bg-white p-4">
              <Text className="mb-3 text-sm font-black text-slate-900">
                Record New Advance / Cash Settlement
              </Text>

              {/* Debit vs Credit Toggle */}
              <View className="mb-3 flex-row gap-2.5">
                <Pressable
                  onPress={() => setEntryType('debit')}
                  className={`min-h-[48px] flex-1 flex-row items-center justify-center rounded-xl border-2 ${
                    entryType === 'debit'
                      ? 'border-amber-800 bg-amber-700'
                      : 'border-slate-300 bg-slate-50'
                  }`}
                >
                  <ArrowUpRight
                    size={17}
                    color={entryType === 'debit' ? '#FFFFFF' : '#334155'}
                  />
                  <Text
                    className={`ml-1.5 text-xs font-extrabold ${
                      entryType === 'debit' ? 'text-white' : 'text-slate-700'
                    }`}
                  >
                    Give Advance (Debit)
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setEntryType('credit');
                    setCategory('Cash Advance');
                  }}
                  className={`min-h-[48px] flex-1 flex-row items-center justify-center rounded-xl border-2 ${
                    entryType === 'credit'
                      ? 'border-emerald-900 bg-emerald-900'
                      : 'border-slate-300 bg-slate-50'
                  }`}
                >
                  <ArrowDownLeft
                    size={17}
                    color={entryType === 'credit' ? '#FFFFFF' : '#334155'}
                  />
                  <Text
                    className={`ml-1.5 text-xs font-extrabold ${
                      entryType === 'credit' ? 'text-white' : 'text-slate-700'
                    }`}
                  >
                    Cash Repaid (Credit)
                  </Text>
                </Pressable>
              </View>

              {errorMsg && (
                <View className="mb-3 rounded-xl border border-red-300 bg-red-50 p-3">
                  <Text className="text-xs font-bold text-red-900">{errorMsg}</Text>
                </View>
              )}
              {successMsg && (
                <View className="mb-3 rounded-xl border border-emerald-300 bg-emerald-50 p-3">
                  <Text className="text-xs font-bold text-emerald-950">{successMsg}</Text>
                </View>
              )}

              {/* Farmer Selector */}
              <Pressable
                onPress={() => setFarmerModalOpen(true)}
                className="mb-3 min-h-[52px] flex-row items-center justify-between rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2"
              >
                <View className="flex-row items-center flex-1">
                  <UserCheck size={18} color="#14532D" />
                  <View className="ml-2.5 flex-1">
                    <Text className="text-sm font-black text-slate-900">
                      {selectedFarmer
                        ? getFarmerDisplayNames(selectedFarmer)
                        : 'Select Farmer Account *'}
                    </Text>
                    {selectedFarmer && (
                      <Text className="text-xs font-bold text-amber-800">
                        Current Pending: {formatCurrency(selectedFarmer.total_pending_advance, sym)}
                      </Text>
                    )}
                  </View>
                </View>
                <Text className="text-xs font-extrabold text-emerald-900">Choose</Text>
              </Pressable>

              {/* Exact Date & Time */}
              <View className="mb-3">
                <DateTimeField
                  label="Transaction Date & Time"
                  valueIso={recordedAtIso}
                  onChangeIso={setRecordedAtIso}
                />
              </View>

              {/* Category Chips */}
              <Text className="mb-1.5 text-xs font-extrabold uppercase text-slate-600">
                Resource / Settlement Category
              </Text>
              <View className="mb-3 flex-row flex-wrap gap-2">
                {ADVANCE_CATEGORIES.map((cat) => {
                  const active = category === cat;
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => setCategory(cat)}
                      className={`rounded-full border px-3.5 py-2 ${
                        active
                          ? 'border-emerald-900 bg-emerald-900'
                          : 'border-slate-300 bg-slate-50'
                      }`}
                    >
                      <Text
                        className={`text-xs font-extrabold ${
                          active ? 'text-white' : 'text-slate-700'
                        }`}
                      >
                        {cat}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Amount & Reason */}
              <Text className="mb-1 text-xs font-extrabold uppercase text-slate-600">
                Amount ({sym}) *
              </Text>
              <TextInput
                value={amountText}
                onChangeText={setAmountText}
                keyboardType="decimal-pad"
                placeholder="e.g. 3000"
                placeholderTextColor="#94A3B8"
                className="mb-3 min-h-[50px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-lg font-black text-slate-900"
              />

              <Text className="mb-1 text-xs font-extrabold uppercase text-slate-600">
                Detailed Reason / Note *
              </Text>
              <TextInput
                value={reason}
                onChangeText={setReason}
                placeholder={
                  entryType === 'debit'
                    ? 'e.g. 4 bags DAP + 4 bags Urea'
                    : 'e.g. Cash received in hand from Rameshwar'
                }
                placeholderTextColor="#94A3B8"
                className="mb-4 min-h-[50px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-sm font-semibold text-slate-900"
              />

              <Pressable
                disabled={saving}
                onPress={handleSaveEntry}
                className={`min-h-[52px] flex-row items-center justify-center rounded-xl px-4 ${
                  entryType === 'debit' ? 'bg-amber-700' : 'bg-emerald-900'
                }`}
              >
                <Plus size={19} color="#FFFFFF" />
                <Text className="ml-2 text-sm font-black text-white">
                  {saving
                    ? 'Saving...'
                    : entryType === 'debit'
                    ? 'Record Advance Given'
                    : 'Record Cash Repayment'}
                </Text>
              </Pressable>
            </View>

            {/* Outstanding Balances Summary with One-Tap Reminder */}
            <View>
              <Text className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Farmers With Pending Advances ({overdueFarmers.length})
              </Text>
              {overdueFarmers.length === 0 ? (
                <View className="rounded-2xl border border-slate-300 bg-white p-5 items-center">
                  <Text className="text-sm font-bold text-emerald-900">
                    All farmer advance accounts are currently cleared!
                  </Text>
                </View>
              ) : (
                <View className="gap-2.5">
                  {overdueFarmers.map((f) => (
                    <View
                      key={f.id}
                      className="flex-row items-center justify-between rounded-2xl border border-amber-300 bg-amber-50 p-3.5"
                    >
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: '/(collector)/farmers/[id]',
                            params: { id: f.id },
                          })
                        }
                        className="flex-1 pr-3"
                      >
                        <Text className="text-sm font-black text-slate-900">
                          {getFarmerDisplayNames(f)}
                        </Text>
                        <Text className="text-xs font-semibold text-slate-700">
                          {f.primary_phone} • {f.address}
                        </Text>
                        <Text className="mt-1 text-base font-black text-amber-900">
                          Pending: {formatCurrency(f.total_pending_advance, sym)}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => setNotifyFarmer(f)}
                        className="min-h-[44px] flex-row items-center rounded-xl bg-emerald-900 px-3.5"
                      >
                        <MessageSquare size={15} color="#FFFFFF" />
                        <Text className="ml-1.5 text-xs font-extrabold text-white">
                          Remind
                        </Text>
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* Full Advances History */}
            <View>
              <Text className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Advances & Settlements History ({advances.length})
              </Text>
              <View className="gap-2">
                {advances.map((a) => {
                  const f = farmerMap.get(a.farmer_id);
                  return (
                    <View
                      key={a.id}
                      className="rounded-2xl border border-slate-200 bg-white p-3.5"
                    >
                      <View className="flex-row items-start justify-between gap-2">
                        <View className="flex-1">
                          <Text className="text-sm font-black text-slate-900">
                            {f ? getFarmerDisplayNames(f) : 'Unknown Farmer'}
                          </Text>
                          <Text className="text-xs font-bold text-slate-700">
                            {a.type === 'debit' ? 'Advance Given' : 'Repaid / Adjusted'} •{' '}
                            {a.category}
                          </Text>
                          <Text className="mt-0.5 text-xs font-medium text-slate-600">
                            {a.reason}
                          </Text>
                          <Text className="mt-1 text-[11px] font-bold text-emerald-900">
                            {formatDateTime(a.recorded_at)}
                          </Text>
                        </View>
                        <View className="items-end">
                          <Text
                            className={`text-sm font-black ${
                              a.type === 'debit' ? 'text-amber-800' : 'text-emerald-900'
                            }`}
                          >
                            {a.type === 'debit' ? '+' : '-'}
                            {formatCurrency(a.amount, sym)}
                          </Text>
                          {!a.procurement_id && (
                            <Pressable
                              onPress={() => setDeleteId(a.id)}
                              className="mt-2 rounded-lg bg-red-50 px-2 py-1"
                            >
                              <Text className="text-[11px] font-bold text-red-800">
                                Delete
                              </Text>
                            </Pressable>
                          )}
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <FarmerPickerModal
        visible={farmerModalOpen}
        farmers={farmers}
        currencySymbol={sym}
        onSelect={(f) => setSelectedFarmer(f)}
        onClose={() => setFarmerModalOpen(false)}
        onQuickAddFarmer={() => router.push('/(collector)/farmers/form')}
      />

      <JointHolderPickerModal
        visible={Boolean(notifyFarmer)}
        farmer={notifyFarmer}
        title="Send Advance Reminder"
        onSelectChannel={handleSendReminder}
        onClose={() => setNotifyFarmer(null)}
      />

      <ConfirmDialog
        visible={Boolean(deleteId)}
        title="Delete Advance Entry?"
        message="This will remove the selected advance/repayment record and recalculate the farmer's pending balance."
        confirmLabel="Delete"
        onCancel={() => setDeleteId(null)}
        onConfirm={async () => {
          const targetId = deleteId;
          setDeleteId(null);
          if (targetId) await removeAdvance(targetId);
        }}
      />
    </View>
  );
}
