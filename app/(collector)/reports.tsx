import {
  FileSpreadsheet,
  FileText,
  Filter,
  Users,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { FarmerPickerModal } from '../../src/components/FarmerPickerModal';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { StatCard } from '../../src/components/StatCard';
import { useData } from '../../src/context/DataContext';
import { Farmer } from '../../src/types';
import { formatCurrency, formatQuintals, formatWeightKg } from '../../src/utils/currency';
import {
  DateFilterPreset,
  formatDateTime,
  getDateRangeBounds,
  isWithinDateRange,
  toLocalDateInput,
} from '../../src/utils/date';
import { exportMultiSheetReportExcel } from '../../src/utils/exportExcel';
import {
  exportFarmerStatementPdf,
  exportSummaryReportPdf,
} from '../../src/utils/exportPdf';
import { getFarmerDisplayNames } from '../../src/utils/phone';

const PRESETS: { id: DateFilterPreset; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'all', label: 'All Dates' },
  { id: 'custom', label: 'Custom Range' },
];

export default function ReportsScreen() {
  const { farmers, procurements, advances, settings, isRefreshing, pullToRefresh } =
    useData();
  const sym = settings.currency_symbol || '₹';

  const [preset, setPreset] = useState<DateFilterPreset>('month');
  const [customStart, setCustomStart] = useState(() => toLocalDateInput(new Date()));
  const [customEnd, setCustomEnd] = useState(() => toLocalDateInput(new Date()));
  const [selectedFarmer, setSelectedFarmer] = useState<Farmer | null>(null);
  const [farmerModalOpen, setFarmerModalOpen] = useState(false);
  const [exporting, setExporting] = useState<'excel' | 'pdf' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const bounds = useMemo(
    () => getDateRangeBounds(preset, customStart, customEnd),
    [customEnd, customStart, preset]
  );

  const filteredFarmers = useMemo(
    () => (selectedFarmer ? [selectedFarmer] : farmers),
    [farmers, selectedFarmer]
  );

  const filteredProcs = useMemo(
    () =>
      procurements.filter((p) => {
        if (selectedFarmer && p.farmer_id !== selectedFarmer.id) return false;
        return isWithinDateRange(p.recorded_at, bounds.start, bounds.end);
      }),
    [bounds.end, bounds.start, procurements, selectedFarmer]
  );

  const filteredAdvances = useMemo(
    () =>
      advances.filter((a) => {
        if (selectedFarmer && a.farmer_id !== selectedFarmer.id) return false;
        return isWithinDateRange(a.recorded_at, bounds.start, bounds.end);
      }),
    [advances, bounds.end, bounds.start, selectedFarmer]
  );

  const summary = useMemo(() => {
    const bags = filteredProcs.reduce((s, p) => s + p.total_bags, 0);
    const netKg = filteredProcs.reduce((s, p) => s + p.net_weight_kg, 0);
    const grossVal = filteredProcs.reduce((s, p) => s + p.gross_earnings, 0);
    const pendingDues = filteredFarmers.reduce(
      (s, f) => s + Math.max(0, f.total_pending_advance),
      0
    );
    return { bags, netKg, grossVal, pendingDues };
  }, [filteredFarmers, filteredProcs]);

  const rangeLabel = useMemo(() => {
    if (preset === 'custom') return `${customStart} to ${customEnd}`;
    return PRESETS.find((p) => p.id === preset)?.label ?? 'All Dates';
  }, [customEnd, customStart, preset]);

  const farmerMap = useMemo(() => new Map(farmers.map((f) => [f.id, f])), [farmers]);

  const handleExportExcel = async () => {
    setExporting('excel');
    setNotice(null);
    try {
      const file = await exportMultiSheetReportExcel({
        farmers: filteredFarmers,
        procurements: filteredProcs,
        advances: filteredAdvances,
        settings,
        filenamePrefix: selectedFarmer
          ? `PaddyKhata_${selectedFarmer.primary_name.replace(/[^a-z0-9]/gi, '_')}`
          : 'PaddyKhata_AllFarmers',
        rangeLabel,
      });
      setNotice(`Multi-sheet Excel workbook exported: ${file}`);
    } catch (err) {
      Alert.alert('Excel Export Failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = async () => {
    setExporting('pdf');
    setNotice(null);
    try {
      if (selectedFarmer) {
        await exportFarmerStatementPdf({
          farmer: selectedFarmer,
          procurements: filteredProcs,
          advances: filteredAdvances,
          settings,
        });
      } else {
        await exportSummaryReportPdf({
          farmers: filteredFarmers,
          procurements: filteredProcs,
          advances: filteredAdvances,
          settings,
          rangeLabel,
        });
      }
      setNotice('Printable A4 PDF report generated.');
    } catch (err) {
      Alert.alert('PDF Export Failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setExporting(null);
    }
  };

  return (
    <View className="flex-1 bg-slate-50">
      <ScreenHeader
        title="Reports & Export Center"
        subtitle="Multi-sheet Excel (.xlsx) & A4 PDF reports"
      />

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

          {/* Filters Card */}
          <View className="rounded-2xl border border-slate-300 bg-white p-4">
            <View className="mb-2.5 flex-row items-center">
              <Filter size={16} color="#14532D" />
              <Text className="ml-1.5 text-xs font-extrabold uppercase text-slate-700">
                Date Range & Farmer Filter
              </Text>
            </View>

            <View className="mb-3 flex-row flex-wrap gap-2">
              {PRESETS.map((p) => {
                const active = preset === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => setPreset(p.id)}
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
                      {p.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {preset === 'custom' && (
              <View className="mb-3 flex-row gap-2.5">
                <View className="flex-1">
                  <Text className="mb-1 text-xs font-bold text-slate-600">
                    Start Date (YYYY-MM-DD)
                  </Text>
                  <TextInput
                    value={customStart}
                    onChangeText={setCustomStart}
                    placeholder="2026-12-01"
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-bold text-slate-900"
                  />
                </View>
                <View className="flex-1">
                  <Text className="mb-1 text-xs font-bold text-slate-600">
                    End Date (YYYY-MM-DD)
                  </Text>
                  <TextInput
                    value={customEnd}
                    onChangeText={setCustomEnd}
                    placeholder="2026-12-31"
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-bold text-slate-900"
                  />
                </View>
              </View>
            )}

            {/* Farmer Filter */}
            <View className="flex-row items-center gap-2">
              <Pressable
                onPress={() => setFarmerModalOpen(true)}
                className="min-h-[48px] flex-1 flex-row items-center justify-between rounded-xl border border-slate-300 bg-slate-50 px-3.5"
              >
                <View className="flex-row items-center flex-1">
                  <Users size={17} color="#14532D" />
                  <Text className="ml-2 text-sm font-extrabold text-slate-900" numberOfLines={1}>
                    {selectedFarmer ? getFarmerDisplayNames(selectedFarmer) : 'All Farmers'}
                  </Text>
                </View>
                <Text className="text-xs font-extrabold text-emerald-900">Filter</Text>
              </Pressable>

              {selectedFarmer && (
                <Pressable
                  onPress={() => setSelectedFarmer(null)}
                  className="min-h-[48px] justify-center rounded-xl border border-slate-300 bg-white px-3"
                >
                  <Text className="text-xs font-extrabold text-slate-700">Clear</Text>
                </Pressable>
              )}
            </View>
          </View>

          {/* Summary KPIs */}
          <View className="flex-row flex-wrap gap-3">
            <View className="min-w-[155px] flex-1">
              <StatCard
                label="Weigh-Ins / Bags"
                value={`${filteredProcs.length} / ${summary.bags} bags`}
                subvalue={rangeLabel}
                tone="green"
              />
            </View>
            <View className="min-w-[155px] flex-1">
              <StatCard
                label="Net Weight"
                value={formatWeightKg(summary.netKg)}
                subvalue={formatQuintals(summary.netKg)}
                tone="green"
              />
            </View>
            <View className="min-w-[155px] flex-1">
              <StatCard
                label="Harvest Value"
                value={formatCurrency(summary.grossVal, sym)}
                tone="slate"
              />
            </View>
            <View className="min-w-[155px] flex-1">
              <StatCard
                label="Pending Advances"
                value={formatCurrency(summary.pendingDues, sym)}
                tone="amber"
              />
            </View>
          </View>

          {/* Export Buttons */}
          <View className="rounded-2xl border border-slate-300 bg-white p-4 gap-3">
            <Text className="text-xs font-extrabold uppercase text-slate-600">
              Download / Share Reports
            </Text>

            <Pressable
              disabled={exporting !== null}
              onPress={handleExportExcel}
              className="min-h-[54px] flex-row items-center justify-center rounded-xl bg-emerald-900 px-4"
            >
              <FileSpreadsheet size={20} color="#FFFFFF" />
              <Text className="ml-2 text-sm font-black text-white">
                {exporting === 'excel'
                  ? 'Building 3-Sheet Workbook...'
                  : 'Export Multi-Sheet Excel (.xlsx)'}
              </Text>
            </Pressable>
            <Text className="text-xs font-medium text-slate-500">
              Includes Sheet 1: Procurement & Weights (Date, Time, Packet Weights), Sheet 2:
              Pending Advances, and Sheet 3: Summary.
            </Text>

            <Pressable
              disabled={exporting !== null}
              onPress={handleExportPdf}
              className="min-h-[54px] flex-row items-center justify-center rounded-xl border-2 border-slate-800 bg-slate-900 px-4"
            >
              <FileText size={20} color="#FFFFFF" />
              <Text className="ml-2 text-sm font-black text-white">
                {exporting === 'pdf'
                  ? 'Generating PDF...'
                  : selectedFarmer
                  ? 'Export Farmer Statement (A4 PDF)'
                  : 'Export Summary Report (A4 PDF)'}
              </Text>
            </Pressable>
          </View>

          {/* Filtered Preview List */}
          <View>
            <Text className="mb-2 text-xs font-extrabold uppercase text-slate-600">
              Filtered Weigh-Ins Preview ({filteredProcs.length})
            </Text>
            {filteredProcs.length === 0 ? (
              <View className="items-center rounded-2xl border border-slate-300 bg-white p-6">
                <Text className="text-sm font-bold text-slate-500">
                  No weigh-ins match the selected date range and farmer filter.
                </Text>
              </View>
            ) : (
              <View className="gap-2">
                {filteredProcs.map((p) => {
                  const f = farmerMap.get(p.farmer_id);
                  return (
                    <View
                      key={p.id}
                      className="rounded-xl border border-slate-200 bg-white p-3.5"
                    >
                      <View className="flex-row justify-between">
                        <View className="flex-1 pr-2">
                          <Text className="text-sm font-black text-slate-900">
                            {f ? getFarmerDisplayNames(f) : 'Unknown'}
                          </Text>
                          <Text className="text-xs font-semibold text-slate-600">
                            {p.total_bags} bags • Net {formatWeightKg(p.net_weight_kg)} • Rate{' '}
                            {formatCurrency(p.rate_per_kg, sym)}/kg
                          </Text>
                          <Text className="mt-1 text-[11px] font-bold text-emerald-900">
                            {formatDateTime(p.recorded_at)}
                          </Text>
                        </View>
                        <View className="items-end">
                          <Text className="text-sm font-black text-emerald-900">
                            {formatCurrency(p.gross_earnings, sym)}
                          </Text>
                          <Text className="text-[11px] font-semibold text-slate-500">
                            Paid {formatCurrency(p.cash_paid_now, sym)}
                          </Text>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      <FarmerPickerModal
        visible={farmerModalOpen}
        farmers={farmers}
        currencySymbol={sym}
        onSelect={(f) => setSelectedFarmer(f)}
        onClose={() => setFarmerModalOpen(false)}
      />
    </View>
  );
}
