import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  FileText,
  Layers,
  MessageSquare,
  Plus,
  RotateCcw,
  Scale,
  Trash2,
  UserCheck,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { DateTimeField } from '../../src/components/DateTimeField';
import { FarmerPickerModal } from '../../src/components/FarmerPickerModal';
import { JointHolderPickerModal } from '../../src/components/JointHolderPickerModal';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { PADDY_VARIETIES } from '../../src/constants/theme';
import { useData } from '../../src/context/DataContext';
import { Farmer, ProcurementRecord } from '../../src/types';
import {
  calculateProcurementTotals,
  getPendingAdvanceBreakdown,
} from '../../src/utils/calculations';
import { formatCurrency, formatQuintals, formatWeightKg, round2 } from '../../src/utils/currency';
import { formatDateTime } from '../../src/utils/date';
import { exportSingleProcurementWeightSheetExcel } from '../../src/utils/exportExcel';
import { exportProcurementSlipPdf } from '../../src/utils/exportPdf';
import {
  buildProcurementReceiptMessage,
  openSmsMessage,
  openWhatsAppMessage,
} from '../../src/utils/messaging';
import { FarmerContactOption, getFarmerDisplayNames } from '../../src/utils/phone';

export default function WeighInScreen() {
  const router = useRouter();
  const { farmerId: paramFarmerId } = useLocalSearchParams<{ farmerId?: string }>();
  const { farmers, advances, settings, recordProcurement } = useData();
  const sym = settings.currency_symbol || '₹';

  const [selectedFarmer, setSelectedFarmer] = useState<Farmer | null>(null);
  const [farmerModalOpen, setFarmerModalOpen] = useState(false);

  const [recordedAtIso, setRecordedAtIso] = useState(() => new Date().toISOString());
  const [paddyVariety, setPaddyVariety] = useState('Swarna (MTU-7029)');
  const [packetWeights, setPacketWeights] = useState<number[]>([]);
  const [bagInput, setBagInput] = useState('');
  const [bulkCount, setBulkCount] = useState('10');
  const [bulkWeight, setBulkWeight] = useState('50');
  const [showBulkBox, setShowBulkBox] = useState(false);

  const [tarePerBagText, setTarePerBagText] = useState(
    String(settings.default_tare_weight_kg ?? 0.5)
  );
  const [moistureText, setMoistureText] = useState('0');
  const [rateMode, setRateMode] = useState<'kg' | 'quintal'>('kg');
  const [rateInputText, setRateInputText] = useState(
    String(settings.default_rate_per_kg ?? 23)
  );

  const [advanceDeductText, setAdvanceDeductText] = useState('0');
  const [cashPaidText, setCashPaidText] = useState('0');
  const [notes, setNotes] = useState('');
  const [showAdvanceReasons, setShowAdvanceReasons] = useState(true);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedRecord, setSavedRecord] = useState<{
    procurement: ProcurementRecord;
    farmer: Farmer;
  } | null>(null);
  const [receiptMsgModal, setReceiptMsgModal] = useState(false);

  // Sync farmer from param or refreshed list
  useEffect(() => {
    if (paramFarmerId) {
      const found = farmers.find((f) => f.id === paramFarmerId);
      if (found) setSelectedFarmer(found);
    } else if (selectedFarmer) {
      const updated = farmers.find((f) => f.id === selectedFarmer.id);
      if (updated) setSelectedFarmer(updated);
    }
  }, [farmers, paramFarmerId, selectedFarmer?.id]);

  // Update default tare & rate when settings change and user hasn't typed bags yet
  useEffect(() => {
    if (packetWeights.length === 0) {
      setTarePerBagText(String(settings.default_tare_weight_kg ?? 0.5));
      if (rateMode === 'kg') {
        setRateInputText(String(settings.default_rate_per_kg ?? 23));
      } else {
        setRateInputText(String(round2((settings.default_rate_per_kg ?? 23) * 100)));
      }
    }
  }, [settings.default_rate_per_kg, settings.default_tare_weight_kg]);

  const breakdown = useMemo(() => {
    if (!selectedFarmer) return { totalPending: 0, openItems: [] };
    return getPendingAdvanceBreakdown(selectedFarmer.id, advances);
  }, [advances, selectedFarmer]);

  const ratePerKg = useMemo(() => {
    const raw = parseFloat(rateInputText);
    if (!Number.isFinite(raw) || raw < 0) return 0;
    return rateMode === 'kg' ? raw : round2(raw / 100);
  }, [rateInputText, rateMode]);

  const calc = useMemo(() => {
    return calculateProcurementTotals({
      packetWeights,
      tareWeightPerBagKg: Math.max(0, parseFloat(tarePerBagText) || 0),
      moistureDeductionKg: Math.max(0, parseFloat(moistureText) || 0),
      ratePerKg,
      currentPendingAdvance: breakdown.totalPending,
      desiredAdvanceDeduction: Math.max(0, parseFloat(advanceDeductText) || 0),
      cashPaidNow: Math.max(0, parseFloat(cashPaidText) || 0),
    });
  }, [
    advanceDeductText,
    breakdown.totalPending,
    cashPaidText,
    moistureText,
    packetWeights,
    ratePerKg,
    tarePerBagText,
  ]);

  // Auto-suggest full advance deduction when farmer or gross earnings change cleanly
  const applySuggestedDeduction = () => {
    setAdvanceDeductText(String(calc.maxDeductibleAdvance));
  };

  const applyPayFullNet = () => {
    setCashPaidText(String(calc.netPayable));
  };

  const handleToggleRateMode = (nextMode: 'kg' | 'quintal') => {
    if (nextMode === rateMode) return;
    const current = parseFloat(rateInputText) || 0;
    if (nextMode === 'quintal') {
      setRateInputText(String(round2(current * 100)));
    } else {
      setRateInputText(String(round2(current / 100)));
    }
    setRateMode(nextMode);
  };

  const addSingleBag = (overrideWeight?: number) => {
    const w = overrideWeight ?? parseFloat(bagInput);
    if (!Number.isFinite(w) || w <= 0) {
      setErrorMsg('Bag weight must be greater than 0 kg.');
      return;
    }
    setErrorMsg(null);
    setPacketWeights((prev) => [...prev, w]);
    if (overrideWeight === undefined) {
      setBagInput('');
    }
  };

  const addBulkBags = () => {
    const count = parseInt(bulkCount, 10);
    const w = parseFloat(bulkWeight);
    if (!Number.isFinite(count) || count <= 0 || count > 500) {
      setErrorMsg('Bulk bag count must be between 1 and 500.');
      return;
    }
    if (!Number.isFinite(w) || w <= 0) {
      setErrorMsg('Bulk bag weight must be greater than 0 kg.');
      return;
    }
    setErrorMsg(null);
    const additions = Array.from({ length: count }, () => w);
    setPacketWeights((prev) => [...prev, ...additions]);
    setShowBulkBox(false);
  };

  const updateBagWeight = (index: number, raw: string) => {
    const parsed = parseFloat(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    setPacketWeights((prev) => prev.map((val, i) => (i === index ? parsed : val)));
  };

  const removeBag = (index: number) => {
    setPacketWeights((prev) => prev.filter((_, i) => i !== index));
  };

  const resetForm = () => {
    setSavedRecord(null);
    setPacketWeights([]);
    setBagInput('');
    setMoistureText('0');
    setAdvanceDeductText('0');
    setCashPaidText('0');
    setNotes('');
    setErrorMsg(null);
    setRecordedAtIso(new Date().toISOString());
  };

  const handleSaveProcurement = async () => {
    setErrorMsg(null);
    if (!selectedFarmer) {
      setErrorMsg('Please select a Farmer Account before saving.');
      return;
    }
    if (calc.totalBags === 0 || calc.grossWeightKg <= 0) {
      setErrorMsg('Please add at least one rice packet weight.');
      return;
    }
    if (calc.netWeightKg <= 0) {
      setErrorMsg('Net weight must be greater than 0 kg after tare & moisture deductions.');
      return;
    }
    if (calc.ratePerKg <= 0) {
      setErrorMsg('Please enter a valid paddy rate.');
      return;
    }

    setSaving(true);
    try {
      const saved = await recordProcurement({
        farmer_id: selectedFarmer.id,
        recorded_at: recordedAtIso,
        paddy_variety: paddyVariety,
        packet_weights: packetWeights,
        total_bags: calc.totalBags,
        gross_weight_kg: calc.grossWeightKg,
        tare_weight_per_bag_kg: Math.max(0, parseFloat(tarePerBagText) || 0),
        moisture_deduction_kg: calc.moistureDeductionKg,
        net_weight_kg: calc.netWeightKg,
        rate_per_kg: calc.ratePerKg,
        gross_earnings: calc.grossEarnings,
        advance_deducted: calc.advanceDeducted,
        net_payable: calc.netPayable,
        cash_paid_now: calc.cashPaidNow,
        remaining_balance_after: calc.remainingBalanceAfter,
        notes,
      });
      setSavedRecord({ procurement: saved, farmer: selectedFarmer });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save weigh-in.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendReceipt = async (
    contact: FarmerContactOption,
    channel: 'whatsapp' | 'sms'
  ) => {
    if (!savedRecord) return;
    setReceiptMsgModal(false);
    const msg = buildProcurementReceiptMessage({
      farmer: savedRecord.farmer,
      procurement: savedRecord.procurement,
      advances,
      settings,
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
        err instanceof Error ? err.message : 'Unable to open messaging app.'
      );
    }
  };

  if (savedRecord) {
    const { procurement, farmer } = savedRecord;
    const unpaidHarvest = Math.max(0, round2(procurement.net_payable - procurement.cash_paid_now));

    return (
      <View className="flex-1 bg-slate-50">
        <ScreenHeader title="Weigh-In Saved" subtitle="Transaction Recorded Live" />
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
          <View className="mx-auto w-full max-w-xl rounded-3xl border border-emerald-300 bg-white p-6">
            <View className="mb-4 items-center">
              <View className="mb-2 h-14 w-14 items-center justify-center rounded-full bg-emerald-100">
                <CheckCircle2 size={32} color="#14532D" />
              </View>
              <Text className="text-xl font-black text-slate-900">
                Procurement Recorded!
              </Text>
              <Text className="mt-1 text-sm font-bold text-emerald-900">
                {getFarmerDisplayNames(farmer)}
              </Text>
              <Text className="text-xs font-semibold text-slate-500">
                {formatDateTime(procurement.recorded_at)}
              </Text>
            </View>

            <View className="mb-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 gap-2">
              <View className="flex-row justify-between">
                <Text className="text-sm font-semibold text-slate-600">Total Bags / Net Weight</Text>
                <Text className="text-sm font-black text-slate-900">
                  {procurement.total_bags} bags • {formatWeightKg(procurement.net_weight_kg)}
                </Text>
              </View>
              <View className="flex-row justify-between">
                <Text className="text-sm font-semibold text-slate-600">Gross Earnings</Text>
                <Text className="text-sm font-black text-slate-900">
                  {formatCurrency(procurement.gross_earnings, sym)}
                </Text>
              </View>
              <View className="flex-row justify-between">
                <Text className="text-sm font-semibold text-slate-600">Advance Deducted</Text>
                <Text className="text-sm font-black text-amber-800">
                  -{formatCurrency(procurement.advance_deducted, sym)}
                </Text>
              </View>
              <View className="flex-row justify-between border-t border-slate-200 pt-2">
                <Text className="text-sm font-extrabold text-slate-800">Net Payable</Text>
                <Text className="text-base font-black text-emerald-900">
                  {formatCurrency(procurement.net_payable, sym)}
                </Text>
              </View>
              <View className="flex-row justify-between">
                <Text className="text-sm font-semibold text-slate-600">Cash Paid Now</Text>
                <Text className="text-sm font-black text-slate-900">
                  {formatCurrency(procurement.cash_paid_now, sym)}
                </Text>
              </View>
              <View className="flex-row justify-between">
                <Text className="text-sm font-semibold text-slate-600">
                  Remaining Pending Advance
                </Text>
                <Text className="text-sm font-black text-amber-900">
                  {formatCurrency(procurement.remaining_balance_after, sym)}
                </Text>
              </View>
              {unpaidHarvest > 0 && (
                <View className="flex-row justify-between">
                  <Text className="text-sm font-semibold text-slate-600">
                    Unpaid Harvest Payable
                  </Text>
                  <Text className="text-sm font-black text-emerald-900">
                    {formatCurrency(unpaidHarvest, sym)}
                  </Text>
                </View>
              )}
            </View>

            <View className="gap-2.5">
              <Pressable
                onPress={() => setReceiptMsgModal(true)}
                className="min-h-[52px] flex-row items-center justify-center rounded-xl bg-emerald-900 px-4"
              >
                <MessageSquare size={19} color="#FFFFFF" />
                <Text className="ml-2 text-sm font-extrabold text-white">
                  Send WhatsApp / SMS Receipt
                </Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  exportProcurementSlipPdf({
                    farmer,
                    procurement,
                    advances,
                    settings,
                  })
                }
                className="min-h-[50px] flex-row items-center justify-center rounded-xl border border-slate-300 bg-white px-4"
              >
                <FileText size={18} color="#0F172A" />
                <Text className="ml-2 text-sm font-extrabold text-slate-900">
                  Download PDF Slip
                </Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  exportSingleProcurementWeightSheetExcel({
                    farmer,
                    procurement,
                    settings,
                  })
                }
                className="min-h-[50px] flex-row items-center justify-center rounded-xl border border-slate-300 bg-white px-4"
              >
                <FileSpreadsheet size={18} color="#14532D" />
                <Text className="ml-2 text-sm font-extrabold text-emerald-950">
                  Export Weight Sheet (Excel)
                </Text>
              </Pressable>

              <Pressable
                onPress={resetForm}
                className="mt-2 min-h-[50px] flex-row items-center justify-center rounded-xl bg-slate-900 px-4"
              >
                <RotateCcw size={18} color="#FFFFFF" />
                <Text className="ml-2 text-sm font-extrabold text-white">
                  Log Another Weigh-In
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>

        <JointHolderPickerModal
          visible={receiptMsgModal}
          farmer={farmer}
          title="Send Weigh-In Receipt"
          onSelectChannel={handleSendReceipt}
          onClose={() => setReceiptMsgModal(false)}
        />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-slate-50">
      <ScreenHeader
        title="Rice Weigh-In & Procurement"
        subtitle="Packet-by-packet logger & advance settlement"
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="mx-auto w-full max-w-4xl gap-4">
            {errorMsg && (
              <View className="rounded-xl border border-red-300 bg-red-50 p-3">
                <Text className="text-sm font-bold text-red-900">{errorMsg}</Text>
              </View>
            )}

            {/* 1. Farmer Selection */}
            <View className="rounded-2xl border border-slate-300 bg-white p-4">
              <Text className="mb-2 text-xs font-extrabold uppercase text-slate-600">
                1. Farmer Account
              </Text>
              <Pressable
                onPress={() => setFarmerModalOpen(true)}
                className="min-h-[54px] flex-row items-center justify-between rounded-xl border-2 border-emerald-800 bg-emerald-50 px-4 py-2.5"
              >
                <View className="flex-row items-center flex-1">
                  <UserCheck size={20} color="#14532D" />
                  <View className="ml-3 flex-1">
                    <Text className="text-base font-black text-emerald-950">
                      {selectedFarmer
                        ? getFarmerDisplayNames(selectedFarmer)
                        : 'Tap to Select Farmer'}
                    </Text>
                    <Text className="text-xs font-bold text-emerald-800">
                      {selectedFarmer
                        ? `${selectedFarmer.primary_phone} • Pending Adv: ${formatCurrency(
                            breakdown.totalPending,
                            sym
                          )}`
                        : 'Search by name, joint holder, phone, or quick-add'}
                    </Text>
                  </View>
                </View>
                <Text className="text-xs font-extrabold uppercase text-emerald-900">
                  {selectedFarmer ? 'Change' : 'Choose'}
                </Text>
              </Pressable>
            </View>

            {/* 2. Date & Time + Paddy Variety */}
            <DateTimeField
              label="2. Weigh-In Date & Time (Live / Editable)"
              valueIso={recordedAtIso}
              onChangeIso={setRecordedAtIso}
            />

            <View className="rounded-2xl border border-slate-300 bg-white p-4">
              <Text className="mb-2 text-xs font-extrabold uppercase text-slate-600">
                Paddy Variety (Optional)
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-2">
                <View className="flex-row gap-2">
                  {PADDY_VARIETIES.map((v) => {
                    const active = paddyVariety === v;
                    return (
                      <Pressable
                        key={v}
                        onPress={() => setPaddyVariety(v)}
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
                          {v}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
              <TextInput
                value={paddyVariety}
                onChangeText={setPaddyVariety}
                placeholder="Or type custom variety..."
                placeholderTextColor="#94A3B8"
                className="min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-semibold text-slate-900"
              />
            </View>

            {/* 3. Packet-by-Packet Weight Logger */}
            <View className="rounded-2xl border border-slate-300 bg-white p-4">
              <View className="mb-2 flex-row items-center justify-between">
                <Text className="text-xs font-extrabold uppercase text-slate-600">
                  3. Packet-by-Packet Weight Logger
                </Text>
                <Pressable
                  onPress={() => setShowBulkBox((v) => !v)}
                  className="flex-row items-center rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1"
                >
                  <Layers size={14} color="#0F172A" />
                  <Text className="ml-1 text-xs font-extrabold text-slate-800">
                    Bulk Add
                  </Text>
                </Pressable>
              </View>

              {/* Single Bag Entry */}
              <View className="mb-2.5 flex-row gap-2">
                <TextInput
                  value={bagInput}
                  onChangeText={setBagInput}
                  keyboardType="decimal-pad"
                  placeholder="Bag weight in kg (e.g. 50.5)"
                  placeholderTextColor="#94A3B8"
                  onSubmitEditing={() => addSingleBag()}
                  className="min-h-[52px] flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-lg font-black text-slate-900"
                />
                <Pressable
                  onPress={() => addSingleBag()}
                  className="min-h-[52px] flex-row items-center justify-center rounded-xl bg-emerald-900 px-5"
                >
                  <Plus size={20} color="#FFFFFF" />
                  <Text className="ml-1 text-sm font-extrabold text-white">Add Bag</Text>
                </Pressable>
              </View>

              {/* Quick Tap Common Bag Weights */}
              <View className="mb-3 flex-row flex-wrap gap-2">
                {[40, 45, 50, 52, 60].map((preset) => (
                  <Pressable
                    key={preset}
                    onPress={() => addSingleBag(preset)}
                    className="min-h-[38px] items-center justify-center rounded-lg border border-emerald-300 bg-emerald-50 px-3"
                  >
                    <Text className="text-xs font-extrabold text-emerald-950">
                      + {preset} kg
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Bulk Add Box */}
              {showBulkBox && (
                <View className="mb-3 rounded-xl border border-slate-300 bg-slate-50 p-3">
                  <Text className="mb-2 text-xs font-extrabold text-slate-700">
                    Bulk Add Identical Bags (e.g., 10 bags × 50 kg)
                  </Text>
                  <View className="flex-row items-center gap-2">
                    <TextInput
                      value={bulkCount}
                      onChangeText={setBulkCount}
                      keyboardType="number-pad"
                      placeholder="Count"
                      className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900"
                    />
                    <Text className="text-sm font-black text-slate-600">×</Text>
                    <TextInput
                      value={bulkWeight}
                      onChangeText={setBulkWeight}
                      keyboardType="decimal-pad"
                      placeholder="kg/bag"
                      className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900"
                    />
                    <Pressable
                      onPress={addBulkBags}
                      className="min-h-[44px] justify-center rounded-lg bg-slate-900 px-3.5"
                    >
                      <Text className="text-xs font-extrabold text-white">Add All</Text>
                    </Pressable>
                  </View>
                </View>
              )}

              {/* Logged Bags List */}
              {packetWeights.length === 0 ? (
                <Text className="py-3 text-center text-xs font-semibold text-slate-500">
                  No bags added yet. Tap &quot;+ 50 kg&quot; or enter each bag weight above.
                </Text>
              ) : (
                <View className="flex-row flex-wrap gap-2">
                  {packetWeights.map((w, idx) => (
                    <View
                      key={idx}
                      className="flex-row items-center rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5"
                    >
                      <Text className="mr-1.5 text-xs font-extrabold text-slate-500">
                        #{idx + 1}
                      </Text>
                      <TextInput
                        defaultValue={String(w)}
                        keyboardType="decimal-pad"
                        onEndEditing={(e) => updateBagWeight(idx, e.nativeEvent.text)}
                        className="w-14 border-b border-slate-300 text-center text-sm font-black text-slate-900"
                      />
                      <Text className="ml-0.5 mr-2 text-xs font-bold text-slate-600">kg</Text>
                      <Pressable onPress={() => removeBag(idx)} hitSlop={8}>
                        <Trash2 size={15} color="#991B1B" />
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* 4. Deductions & Rate */}
            <View className="rounded-2xl border border-slate-300 bg-white p-4">
              <Text className="mb-3 text-xs font-extrabold uppercase text-slate-600">
                4. Deductions & Rate
              </Text>

              <View className="mb-3 flex-row gap-3">
                <View className="flex-1">
                  <Text className="mb-1 text-xs font-bold text-slate-600">
                    Tare / Bag (kg)
                  </Text>
                  <TextInput
                    value={tarePerBagText}
                    onChangeText={setTarePerBagText}
                    keyboardType="decimal-pad"
                    className="min-h-[48px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-base font-bold text-slate-900"
                  />
                </View>
                <View className="flex-1">
                  <Text className="mb-1 text-xs font-bold text-slate-600">
                    Moisture / Wastage (kg)
                  </Text>
                  <TextInput
                    value={moistureText}
                    onChangeText={setMoistureText}
                    keyboardType="decimal-pad"
                    className="min-h-[48px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-base font-bold text-slate-900"
                  />
                </View>
              </View>

              <View className="mb-2 flex-row items-center justify-between">
                <Text className="text-xs font-bold text-slate-600">
                  Rate ({rateMode === 'kg' ? `${sym} per kg` : `${sym} per Quintal / 100 kg`})
                </Text>
                <View className="flex-row rounded-lg border border-slate-300 bg-slate-100 p-0.5">
                  <Pressable
                    onPress={() => handleToggleRateMode('kg')}
                    className={`rounded-md px-2.5 py-1 ${
                      rateMode === 'kg' ? 'bg-emerald-900' : 'bg-transparent'
                    }`}
                  >
                    <Text
                      className={`text-xs font-extrabold ${
                        rateMode === 'kg' ? 'text-white' : 'text-slate-700'
                      }`}
                    >
                      Per kg
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleToggleRateMode('quintal')}
                    className={`rounded-md px-2.5 py-1 ${
                      rateMode === 'quintal' ? 'bg-emerald-900' : 'bg-transparent'
                    }`}
                  >
                    <Text
                      className={`text-xs font-extrabold ${
                        rateMode === 'quintal' ? 'text-white' : 'text-slate-700'
                      }`}
                    >
                      Per Quintal
                    </Text>
                  </Pressable>
                </View>
              </View>

              <TextInput
                value={rateInputText}
                onChangeText={setRateInputText}
                keyboardType="decimal-pad"
                className="mb-3 min-h-[50px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-lg font-black text-slate-900"
              />

              {/* Computed Weight & Gross Box */}
              <View className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 gap-1.5">
                <View className="flex-row justify-between">
                  <Text className="text-xs font-bold text-slate-700">
                    Gross Weight ({calc.totalBags} bags)
                  </Text>
                  <Text className="text-xs font-black text-slate-900">
                    {formatWeightKg(calc.grossWeightKg)}
                  </Text>
                </View>
                <View className="flex-row justify-between">
                  <Text className="text-xs font-bold text-slate-700">
                    Less Tare ({formatWeightKg(calc.totalTareKg)}) + Moisture (
                    {formatWeightKg(calc.moistureDeductionKg)})
                  </Text>
                  <Text className="text-xs font-black text-red-800">
                    -{formatWeightKg(calc.totalTareKg + calc.moistureDeductionKg)}
                  </Text>
                </View>
                <View className="flex-row justify-between border-t border-emerald-200 pt-1.5">
                  <Text className="text-sm font-black text-emerald-950">Net Weight</Text>
                  <Text className="text-sm font-black text-emerald-950">
                    {formatWeightKg(calc.netWeightKg)} ({formatQuintals(calc.netWeightKg)})
                  </Text>
                </View>
                <View className="flex-row justify-between">
                  <Text className="text-sm font-black text-emerald-950">
                    Gross Earnings (@ {formatCurrency(calc.ratePerKg, sym)}/kg)
                  </Text>
                  <Text className="text-base font-black text-emerald-900">
                    {formatCurrency(calc.grossEarnings, sym)}
                  </Text>
                </View>
              </View>
            </View>

            {/* 5. Automatic Settlement Calculator */}
            <View className="rounded-2xl border border-slate-300 bg-white p-4">
              <Text className="mb-2 text-xs font-extrabold uppercase text-slate-600">
                5. Advance Settlement & Spot Cash
              </Text>

              {/* Collapsible Pending Advance Reasons */}
              {selectedFarmer && (
                <View className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3">
                  <Pressable
                    onPress={() => setShowAdvanceReasons((v) => !v)}
                    className="flex-row items-center justify-between"
                  >
                    <View>
                      <Text className="text-xs font-extrabold uppercase text-amber-950">
                        Current Pending Advance
                      </Text>
                      <Text className="text-lg font-black text-amber-900">
                        {formatCurrency(breakdown.totalPending, sym)}
                      </Text>
                    </View>
                    <View className="flex-row items-center">
                      <Text className="mr-1 text-xs font-bold text-amber-900">
                        {breakdown.openItems.length} item(s)
                      </Text>
                      {showAdvanceReasons ? (
                        <ChevronUp size={18} color="#78350F" />
                      ) : (
                        <ChevronDown size={18} color="#78350F" />
                      )}
                    </View>
                  </Pressable>

                  {showAdvanceReasons && breakdown.openItems.length > 0 && (
                    <View className="mt-2.5 border-t border-amber-200 pt-2 gap-1.5">
                      {breakdown.openItems.map((item) => (
                        <View
                          key={item.advance.id}
                          className="flex-row justify-between"
                        >
                          <View className="flex-1 pr-2">
                            <Text className="text-xs font-bold text-slate-900">
                              • {item.advance.category}: {item.advance.reason}
                            </Text>
                            <Text className="text-[11px] font-semibold text-slate-600">
                              {formatDateTime(item.advance.recorded_at)}
                            </Text>
                          </View>
                          <Text className="text-xs font-black text-amber-900">
                            {formatCurrency(item.remainingAmount, sym)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              )}

              {/* Advance Deduction Input */}
              <View className="mb-1.5 flex-row items-center justify-between">
                <Text className="text-xs font-bold text-slate-700">
                  Deduct Advance from Harvest (Max:{' '}
                  {formatCurrency(calc.maxDeductibleAdvance, sym)})
                </Text>
                <View className="flex-row gap-1.5">
                  <Pressable
                    onPress={() => setAdvanceDeductText('0')}
                    className="rounded-md border border-slate-300 bg-slate-100 px-2 py-1"
                  >
                    <Text className="text-[11px] font-extrabold text-slate-700">0</Text>
                  </Pressable>
                  <Pressable
                    onPress={applySuggestedDeduction}
                    className="rounded-md bg-amber-700 px-2.5 py-1"
                  >
                    <Text className="text-[11px] font-extrabold text-white">Deduct Max</Text>
                  </Pressable>
                </View>
              </View>
              <TextInput
                value={advanceDeductText}
                onChangeText={setAdvanceDeductText}
                keyboardType="decimal-pad"
                className="mb-3 min-h-[48px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-base font-black text-slate-900"
              />

              {/* Net Payable Highlight */}
              <View className="mb-3 rounded-xl border border-emerald-300 bg-emerald-900 p-3.5">
                <View className="flex-row items-center justify-between">
                  <Text className="text-sm font-extrabold text-emerald-100">
                    Net Payable to Farmer
                  </Text>
                  <Text className="text-2xl font-black text-white">
                    {formatCurrency(calc.netPayable, sym)}
                  </Text>
                </View>
                <Text className="mt-1 text-xs font-bold text-emerald-200">
                  Remaining Pending Advance After Weigh-In:{' '}
                  {formatCurrency(calc.remainingPendingAdvanceAfter, sym)}
                </Text>
              </View>

              {/* Cash Paid on the Spot */}
              <View className="mb-1.5 flex-row items-center justify-between">
                <Text className="text-xs font-bold text-slate-700">
                  Physical Cash Paid on the Spot
                </Text>
                <Pressable
                  onPress={applyPayFullNet}
                  className="rounded-md bg-emerald-800 px-2.5 py-1"
                >
                  <Text className="text-[11px] font-extrabold text-white">
                    Pay Full ({formatCurrency(calc.netPayable, sym)})
                  </Text>
                </Pressable>
              </View>
              <TextInput
                value={cashPaidText}
                onChangeText={setCashPaidText}
                keyboardType="decimal-pad"
                className="mb-3 min-h-[48px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-base font-black text-slate-900"
              />

              <Text className="mb-1 text-xs font-bold text-slate-600">
                Weigh-In Notes (Optional)
              </Text>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                placeholder="Grain quality, vehicle #, remarks..."
                placeholderTextColor="#94A3B8"
                className="mb-4 min-h-[46px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-medium text-slate-900"
              />

              <Pressable
                disabled={saving}
                onPress={handleSaveProcurement}
                className="min-h-[56px] flex-row items-center justify-center rounded-2xl bg-emerald-900 px-4"
              >
                <Scale size={20} color="#FFFFFF" />
                <Text className="ml-2 text-base font-black text-white">
                  {saving ? 'Saving Weigh-In...' : 'Save Weigh-In & Update Ledger'}
                </Text>
              </Pressable>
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
    </View>
  );
}
