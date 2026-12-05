import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as XLSX from 'xlsx';
import {
  AdvanceRecord,
  BusinessSettings,
  Farmer,
  ProcurementRecord,
} from '../types';
import { formatDateOnly, formatDateTime, formatTimeOnly } from './date';
import { getFarmerAllPhonesText, getFarmerDisplayNames } from './phone';
import { round2, round3 } from './currency';

async function saveAndShareWorkbook(wb: XLSX.WorkBook, filename: string): Promise<void> {
  if (Platform.OS === 'web') {
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
    const blob = new Blob([out], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return;
  }

  const base64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' }) as string;
  const baseDir = FileSystem.documentDirectory || FileSystem.cacheDirectory;
  if (!baseDir) {
    throw new Error('No writable directory available on this device.');
  }
  const fileUri = `${baseDir}${filename}`;
  await FileSystem.writeAsStringAsync(fileUri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(fileUri, {
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      dialogTitle: `Export ${filename}`,
      UTI: 'com.microsoft.excel.xlsx',
    });
  }
}

export async function exportMultiSheetReportExcel(params: {
  farmers: Farmer[];
  procurements: ProcurementRecord[];
  advances: AdvanceRecord[];
  settings: BusinessSettings;
  filenamePrefix?: string;
  rangeLabel?: string;
}): Promise<string> {
  const {
    farmers,
    procurements,
    advances,
    settings,
    filenamePrefix = 'Paddy_Khata_Report',
    rangeLabel = 'All Dates',
  } = params;

  const farmerMap = new Map<string, Farmer>();
  farmers.forEach((f) => farmerMap.set(f.id, f));

  const sortedProcs = [...procurements].sort(
    (a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime()
  );

  // Sheet 1: Procurement & Weights
  const procurementRows = sortedProcs.map((p) => {
    const f = farmerMap.get(p.farmer_id);
    const farmerNames = f ? getFarmerDisplayNames(f) : 'Unknown Farmer';
    const phones = f ? getFarmerAllPhonesText(f) : '';
    const address = f ? f.address : '';
    const tareTotal = round3(p.total_bags * p.tare_weight_per_bag_kg);

    return {
      Date: formatDateOnly(p.recorded_at),
      Time: formatTimeOnly(p.recorded_at),
      'Farmer / Joint Account Names': farmerNames,
      'Account Type': f?.account_type === 'joint' ? 'Joint' : 'Individual',
      'Phone(s)': phones,
      Address: address,
      'Paddy Variety': p.paddy_variety || '-',
      'Total Bags': p.total_bags,
      'Individual Packet Weights (kg)': p.packet_weights.join(', '),
      'Gross Weight (kg)': round3(p.gross_weight_kg),
      'Tare Deduction (kg)': tareTotal,
      'Moisture Deduction (kg)': round3(p.moisture_deduction_kg),
      'Net Weight (kg)': round3(p.net_weight_kg),
      'Net Weight (Quintals)': round3(p.net_weight_kg / 100),
      [`Rate/kg (${settings.currency_symbol})`]: round2(p.rate_per_kg),
      [`Gross Earnings (${settings.currency_symbol})`]: round2(p.gross_earnings),
      [`Advance Deducted (${settings.currency_symbol})`]: round2(p.advance_deducted),
      [`Net Payable (${settings.currency_symbol})`]: round2(p.net_payable),
      [`Cash Paid Now (${settings.currency_symbol})`]: round2(p.cash_paid_now),
      [`Remaining Pending Advance (${settings.currency_symbol})`]: round2(
        p.remaining_balance_after
      ),
    };
  });

  // Sheet 2: Pending Advances & Advance Ledger
  const sortedAdvances = [...advances].sort(
    (a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime()
  );

  const advanceRows = sortedAdvances.map((a) => {
    const f = farmerMap.get(a.farmer_id);
    return {
      Date: formatDateOnly(a.recorded_at),
      Time: formatTimeOnly(a.recorded_at),
      'Farmer / Joint Account Names': f ? getFarmerDisplayNames(f) : 'Unknown Farmer',
      'Phone(s)': f ? getFarmerAllPhonesText(f) : '',
      Type: a.type === 'debit' ? 'Advance Given (Debit)' : 'Repaid / Adjusted (Credit)',
      Category: a.category,
      Reason: a.reason,
      [`Amount (${settings.currency_symbol})`]: round2(a.amount),
      [`Current Farmer Pending Total (${settings.currency_symbol})`]: f
        ? round2(f.total_pending_advance)
        : 0,
    };
  });

  // Sheet 3: Summary
  const totalBags = sortedProcs.reduce((s, p) => s + p.total_bags, 0);
  const totalGrossKg = round3(sortedProcs.reduce((s, p) => s + p.gross_weight_kg, 0));
  const totalNetKg = round3(sortedProcs.reduce((s, p) => s + p.net_weight_kg, 0));
  const totalGrossEarnings = round2(sortedProcs.reduce((s, p) => s + p.gross_earnings, 0));
  const totalAdvanceDeducted = round2(sortedProcs.reduce((s, p) => s + p.advance_deducted, 0));
  const totalNetPayable = round2(sortedProcs.reduce((s, p) => s + p.net_payable, 0));
  const totalCashPaid = round2(sortedProcs.reduce((s, p) => s + p.cash_paid_now, 0));
  const totalPendingDues = round2(
    farmers.reduce((s, f) => s + Math.max(0, f.total_pending_advance), 0)
  );

  const summaryRows = [
    { Metric: 'Business Name', Value: settings.business_name },
    { Metric: 'Collector', Value: `${settings.collector_name} (${settings.collector_phone || '-'})` },
    { Metric: 'Report Period', Value: rangeLabel },
    { Metric: 'Generated Date & Time', Value: formatDateTime(new Date()) },
    { Metric: 'Farmers Included', Value: farmers.length },
    { Metric: 'Total Weigh-In Sessions', Value: sortedProcs.length },
    { Metric: 'Total Bags', Value: totalBags },
    { Metric: 'Total Gross Weight (kg)', Value: totalGrossKg },
    { Metric: 'Total Net Weight (kg)', Value: totalNetKg },
    { Metric: 'Total Net Weight (Quintals)', Value: round3(totalNetKg / 100) },
    { Metric: `Total Procurement Value (${settings.currency_symbol})`, Value: totalGrossEarnings },
    { Metric: `Total Advance Deducted (${settings.currency_symbol})`, Value: totalAdvanceDeducted },
    { Metric: `Total Net Payable (${settings.currency_symbol})`, Value: totalNetPayable },
    { Metric: `Total Cash Paid (${settings.currency_symbol})`, Value: totalCashPaid },
    { Metric: `Total Pending Advances Across Listed Farmers (${settings.currency_symbol})`, Value: totalPendingDues },
  ];

  const wb = XLSX.utils.book_new();
  const wsProc = XLSX.utils.json_to_sheet(
    procurementRows.length > 0
      ? procurementRows
      : [{ Info: 'No procurement weigh-ins in selected range.' }]
  );
  const wsAdv = XLSX.utils.json_to_sheet(
    advanceRows.length > 0
      ? advanceRows
      : [{ Info: 'No advance or cash settlement records in selected range.' }]
  );
  const wsSum = XLSX.utils.json_to_sheet(summaryRows);

  XLSX.utils.book_append_sheet(wb, wsProc, 'Procurement & Weights');
  XLSX.utils.book_append_sheet(wb, wsAdv, 'Pending Advances');
  XLSX.utils.book_append_sheet(wb, wsSum, 'Summary');

  const safeStamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const filename = `${filenamePrefix}_${safeStamp}.xlsx`;
  await saveAndShareWorkbook(wb, filename);
  return filename;
}

export async function exportSingleProcurementWeightSheetExcel(params: {
  farmer: Farmer;
  procurement: ProcurementRecord;
  settings: BusinessSettings;
}): Promise<string> {
  const { farmer, procurement, settings } = params;
  const wb = XLSX.utils.book_new();

  const packetRows = procurement.packet_weights.map((weight, index) => ({
    'Bag #': index + 1,
    'Weight (kg)': round3(weight),
    'Tare/Bag (kg)': round3(procurement.tare_weight_per_bag_kg),
    'Net Bag Weight (kg)': Math.max(0, round3(weight - procurement.tare_weight_per_bag_kg)),
  }));

  const metaRows = [
    { Field: 'Business Name', Value: settings.business_name },
    { Field: 'Date', Value: formatDateOnly(procurement.recorded_at) },
    { Field: 'Time', Value: formatTimeOnly(procurement.recorded_at) },
    { Field: 'Farmer / Joint Account', Value: getFarmerDisplayNames(farmer) },
    { Field: 'Phone(s)', Value: getFarmerAllPhonesText(farmer) },
    { Field: 'Address', Value: farmer.address },
    { Field: 'Paddy Variety', Value: procurement.paddy_variety || '-' },
    { Field: 'Total Bags', Value: procurement.total_bags },
    { Field: 'Gross Weight (kg)', Value: procurement.gross_weight_kg },
    { Field: 'Moisture Deduction (kg)', Value: procurement.moisture_deduction_kg },
    { Field: 'Net Weight (kg)', Value: procurement.net_weight_kg },
    { Field: `Rate/kg (${settings.currency_symbol})`, Value: procurement.rate_per_kg },
    { Field: `Gross Earnings (${settings.currency_symbol})`, Value: procurement.gross_earnings },
    { Field: `Advance Deducted (${settings.currency_symbol})`, Value: procurement.advance_deducted },
    { Field: `Net Payable (${settings.currency_symbol})`, Value: procurement.net_payable },
    { Field: `Cash Paid Now (${settings.currency_symbol})`, Value: procurement.cash_paid_now },
    { Field: `Remaining Pending Advance (${settings.currency_symbol})`, Value: procurement.remaining_balance_after },
  ];

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(packetRows), 'Bag Weights');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(metaRows), 'Settlement Slip');

  const safeName = farmer.primary_name.replace(/[^a-z0-9]/gi, '_');
  const filename = `WeightSheet_${safeName}_${formatDateOnly(procurement.recorded_at).replace(/\s+/g, '-')}.xlsx`;
  await saveAndShareWorkbook(wb, filename);
  return filename;
}
