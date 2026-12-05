import { Linking, Platform } from 'react-native';
import {
  AdvanceRecord,
  BusinessSettings,
  Farmer,
  ProcurementRecord,
} from '../types';
import {
  computeFarmerUnpaidHarvestDue,
  getPendingAdvanceBreakdown,
} from './calculations';
import { formatCurrency, formatWeightKg } from './currency';
import { formatDateTime } from './date';
import { getFarmerDisplayNames } from './phone';

export function formatWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

export function buildFarmerStatementMessage(params: {
  farmer: Farmer;
  advances: AdvanceRecord[];
  procurements: ProcurementRecord[];
  settings: BusinessSettings;
  recipientName?: string;
}): string {
  const { farmer, advances, procurements, settings, recipientName } = params;
  const sym = settings.currency_symbol || '₹';
  const accountNames = getFarmerDisplayNames(farmer);
  const nowStr = formatDateTime(new Date());
  const { totalPending, openItems } = getPendingAdvanceBreakdown(farmer.id, advances);
  const unpaidHarvest = computeFarmerUnpaidHarvestDue(farmer.id, procurements);

  const sortedProc = [...procurements]
    .filter((p) => p.farmer_id === farmer.id)
    .sort((a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime());
  const latestProc = sortedProc[0];

  const lines: string[] = [
    `*${settings.business_name}*`,
    `Khata Statement (${nowStr})`,
    `Account: ${accountNames}${farmer.account_type === 'joint' ? ' (Joint Account)' : ''}`,
    recipientName && recipientName !== accountNames ? `Attn: ${recipientName}` : '',
    '',
  ].filter((l) => l !== '');

  if (totalPending > 0 && openItems.length > 0) {
    lines.push(`Pending Advances (${formatCurrency(totalPending, sym)}):`);
    openItems.slice(0, 6).forEach((item) => {
      lines.push(
        `- ${item.advance.category}: ${formatCurrency(item.remainingAmount, sym)} (${item.advance.reason}, ${formatDateTime(item.advance.recorded_at)})`
      );
    });
    if (openItems.length > 6) {
      lines.push(`- ...and ${openItems.length - 6} more item(s)`);
    }
    lines.push('');
  } else {
    lines.push(`Pending Advance: ${formatCurrency(0, sym)} (Cleared)`);
    lines.push('');
  }

  if (latestProc) {
    lines.push(`Recent Rice Weigh-In (${formatDateTime(latestProc.recorded_at)}):`);
    lines.push(
      `${latestProc.total_bags} bags | Net ${formatWeightKg(latestProc.net_weight_kg)} @ ${formatCurrency(latestProc.rate_per_kg, sym)}/kg = ${formatCurrency(latestProc.gross_earnings, sym)}`
    );
    if (latestProc.advance_deducted > 0) {
      lines.push(`Advance Deducted: ${formatCurrency(latestProc.advance_deducted, sym)}`);
    }
    lines.push(
      `Net Payable: ${formatCurrency(latestProc.net_payable, sym)} | Cash Paid: ${formatCurrency(latestProc.cash_paid_now, sym)}`
    );
    lines.push('');
  }

  lines.push(`*Current Pending Advance Balance: ${formatCurrency(totalPending, sym)}*`);
  if (unpaidHarvest > 0) {
    lines.push(`*Balance Payable to Farmer: ${formatCurrency(unpaidHarvest, sym)}*`);
  }
  if (settings.collector_phone) {
    lines.push(`Contact: ${settings.collector_name} (${settings.collector_phone})`);
  }

  return lines.join('\n');
}

export function buildProcurementReceiptMessage(params: {
  farmer: Farmer;
  procurement: ProcurementRecord;
  advances: AdvanceRecord[];
  settings: BusinessSettings;
}): string {
  const { farmer, procurement, advances, settings } = params;
  const sym = settings.currency_symbol || '₹';
  const accountNames = getFarmerDisplayNames(farmer);
  const { openItems } = getPendingAdvanceBreakdown(farmer.id, advances);

  const lines: string[] = [
    `*${settings.business_name} — Rice Weigh-In Receipt*`,
    `Date & Time: ${formatDateTime(procurement.recorded_at)}`,
    `Farmer: ${accountNames}${farmer.account_type === 'joint' ? ' (Joint)' : ''}`,
    procurement.paddy_variety ? `Variety: ${procurement.paddy_variety}` : '',
    `Bags: ${procurement.total_bags} | Gross: ${formatWeightKg(procurement.gross_weight_kg)} | Net: ${formatWeightKg(procurement.net_weight_kg)}`,
    `Rate: ${formatCurrency(procurement.rate_per_kg, sym)}/kg`,
    `Gross Value: ${formatCurrency(procurement.gross_earnings, sym)}`,
    `Advance Deducted: ${formatCurrency(procurement.advance_deducted, sym)}`,
    `Net Payable: ${formatCurrency(procurement.net_payable, sym)}`,
    `Cash Paid Now: ${formatCurrency(procurement.cash_paid_now, sym)}`,
    `Remaining Pending Advance: ${formatCurrency(procurement.remaining_balance_after, sym)}`,
  ].filter((l) => l !== '');

  if (procurement.remaining_balance_after > 0 && openItems.length > 0) {
    const reasonsSummary = openItems
      .slice(0, 4)
      .map((i) => `${i.advance.category} ${formatCurrency(i.remainingAmount, sym)}`)
      .join(', ');
    lines.push(`Open Advance Reasons: ${reasonsSummary}`);
  }

  const unpaid = Math.max(0, procurement.net_payable - procurement.cash_paid_now);
  if (unpaid > 0) {
    lines.push(`Unpaid Harvest Payable to Farmer: ${formatCurrency(unpaid, sym)}`);
  }

  return lines.join('\n');
}

export async function openWhatsAppMessage(phone: string, message: string): Promise<void> {
  const waPhone = formatWhatsAppPhone(phone);
  const encoded = encodeURIComponent(message);
  const webUrl = `https://wa.me/${waPhone}?text=${encoded}`;

  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      window.open(webUrl, '_blank', 'noopener,noreferrer');
      return;
    }
  }

  const nativeUrl = `whatsapp://send?phone=${waPhone}&text=${encoded}`;
  const canOpenNative = await Linking.canOpenURL(nativeUrl);
  if (canOpenNative) {
    await Linking.openURL(nativeUrl);
  } else {
    await Linking.openURL(webUrl);
  }
}

export async function openSmsMessage(phone: string, message: string): Promise<void> {
  const cleanPhone = phone.replace(/\s+/g, '');
  const separator = Platform.OS === 'ios' ? '&' : '?';
  const url = `sms:${cleanPhone}${separator}body=${encodeURIComponent(message)}`;
  await Linking.openURL(url);
}
