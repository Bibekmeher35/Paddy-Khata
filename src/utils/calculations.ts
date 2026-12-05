import {
  AdvanceRecord,
  CombinedLedgerEntry,
  Farmer,
  ProcurementRecord,
} from '../types';
import { formatCurrency, formatWeightKg, round2, round3 } from './currency';

export interface ProcurementCalculationInput {
  packetWeights: number[];
  tareWeightPerBagKg: number;
  moistureDeductionKg: number;
  ratePerKg: number;
  currentPendingAdvance: number;
  desiredAdvanceDeduction: number;
  cashPaidNow: number;
}

export interface ProcurementCalculationResult {
  totalBags: number;
  grossWeightKg: number;
  totalTareKg: number;
  moistureDeductionKg: number;
  netWeightKg: number;
  ratePerKg: number;
  grossEarnings: number;
  maxDeductibleAdvance: number;
  advanceDeducted: number;
  netPayable: number;
  cashPaidNow: number;
  remainingPendingAdvanceAfter: number;
  unpaidHarvestPayableAfter: number;
  remainingBalanceAfter: number;
}

export function calculateProcurementTotals(
  input: ProcurementCalculationInput
): ProcurementCalculationResult {
  const cleanWeights = input.packetWeights.filter((w) => Number.isFinite(w) && w > 0);
  const totalBags = cleanWeights.length;
  const grossWeightKg = round3(cleanWeights.reduce((sum, w) => sum + w, 0));
  const tarePerBag = Math.max(0, input.tareWeightPerBagKg || 0);
  const totalTareKg = round3(totalBags * tarePerBag);
  const moistureDeductionKg = Math.max(0, input.moistureDeductionKg || 0);
  const netWeightKg = Math.max(0, round3(grossWeightKg - totalTareKg - moistureDeductionKg));
  const ratePerKg = Math.max(0, input.ratePerKg || 0);
  const grossEarnings = round2(netWeightKg * ratePerKg);

  const pendingBefore = Math.max(0, round2(input.currentPendingAdvance || 0));
  const maxDeductibleAdvance = Math.min(pendingBefore, grossEarnings);
  const advanceDeducted = Math.min(
    maxDeductibleAdvance,
    Math.max(0, round2(input.desiredAdvanceDeduction || 0))
  );

  const netPayable = Math.max(0, round2(grossEarnings - advanceDeducted));
  const cashPaidNow = Math.max(0, round2(input.cashPaidNow || 0));
  const remainingPendingAdvanceAfter = Math.max(0, round2(pendingBefore - advanceDeducted));
  const unpaidHarvestPayableAfter = Math.max(0, round2(netPayable - cashPaidNow));
  const remainingBalanceAfter = remainingPendingAdvanceAfter;

  return {
    totalBags,
    grossWeightKg,
    totalTareKg,
    moistureDeductionKg,
    netWeightKg,
    ratePerKg,
    grossEarnings,
    maxDeductibleAdvance,
    advanceDeducted,
    netPayable,
    cashPaidNow,
    remainingPendingAdvanceAfter,
    unpaidHarvestPayableAfter,
    remainingBalanceAfter,
  };
}

export function computeFarmerPendingAdvance(
  farmerId: string,
  advances: AdvanceRecord[]
): number {
  const net = advances
    .filter((a) => a.farmer_id === farmerId)
    .reduce((acc, item) => {
      return item.type === 'debit' ? acc + item.amount : acc - item.amount;
    }, 0);
  return Math.max(0, round2(net));
}

export function computeFarmerUnpaidHarvestDue(
  farmerId: string,
  procurements: ProcurementRecord[]
): number {
  const unpaid = procurements
    .filter((p) => p.farmer_id === farmerId)
    .reduce((acc, p) => acc + Math.max(0, p.net_payable - p.cash_paid_now), 0);
  return Math.max(0, round2(unpaid));
}

export interface PendingAdvanceBreakdownItem {
  advance: AdvanceRecord;
  remainingAmount: number;
}

/**
 * Allocates repayments FIFO across chronological debit advances so both the
 * collector and farmer can see exactly which reasons remain unpaid.
 */
export function getPendingAdvanceBreakdown(
  farmerId: string,
  advances: AdvanceRecord[]
): {
  totalPending: number;
  openItems: PendingAdvanceBreakdownItem[];
  allDebits: AdvanceRecord[];
  allCredits: AdvanceRecord[];
} {
  const farmerAdvances = advances
    .filter((a) => a.farmer_id === farmerId)
    .sort((a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime());

  const debits = farmerAdvances.filter((a) => a.type === 'debit');
  const credits = farmerAdvances.filter((a) => a.type === 'credit');
  let remainingCreditPool = credits.reduce((sum, c) => sum + c.amount, 0);

  const openItems: PendingAdvanceBreakdownItem[] = [];
  for (const debit of debits) {
    if (remainingCreditPool >= debit.amount) {
      remainingCreditPool = round2(remainingCreditPool - debit.amount);
    } else {
      const remainingAmount = round2(debit.amount - remainingCreditPool);
      remainingCreditPool = 0;
      if (remainingAmount > 0) {
        openItems.push({ advance: debit, remainingAmount });
      }
    }
  }

  const totalPending = round2(
    openItems.reduce((sum, item) => sum + item.remainingAmount, 0)
  );

  return {
    totalPending,
    openItems: openItems.reverse(),
    allDebits: [...debits].reverse(),
    allCredits: [...credits].reverse(),
  };
}

export function buildCombinedLedger(
  farmerId: string,
  procurements: ProcurementRecord[],
  advances: AdvanceRecord[],
  currencySymbol = '₹'
): CombinedLedgerEntry[] {
  const entries: CombinedLedgerEntry[] = [];

  for (const p of procurements) {
    if (p.farmer_id !== farmerId) continue;
    const varietyText = p.paddy_variety ? ` • ${p.paddy_variety}` : '';
    entries.push({
      id: `proc-${p.id}`,
      kind: 'procurement',
      farmer_id: farmerId,
      recorded_at: p.recorded_at,
      title: `Rice Weigh-In (${p.total_bags} bags, ${formatWeightKg(p.net_weight_kg)})`,
      subtitle: `Gross ${formatCurrency(p.gross_earnings, currencySymbol)} • Deducted ${formatCurrency(
        p.advance_deducted,
        currencySymbol
      )} • Paid ${formatCurrency(p.cash_paid_now, currencySymbol)}${varietyText}`,
      amount: p.gross_earnings,
      procurement: p,
    });
  }

  for (const a of advances) {
    if (a.farmer_id !== farmerId) continue;
    if (a.type === 'debit') {
      entries.push({
        id: `adv-${a.id}`,
        kind: 'advance_debit',
        farmer_id: farmerId,
        recorded_at: a.recorded_at,
        title: `Advance Given • ${a.category}`,
        subtitle: a.reason,
        amount: a.amount,
        advance: a,
      });
    } else {
      entries.push({
        id: `adv-${a.id}`,
        kind: 'advance_credit',
        farmer_id: farmerId,
        recorded_at: a.recorded_at,
        title: a.procurement_id
          ? 'Advance Adjusted via Rice Delivery'
          : `Cash Repayment • ${a.category}`,
        subtitle: a.reason,
        amount: a.amount,
        advance: a,
      });
    }
  }

  return entries.sort(
    (a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime()
  );
}

export function recalculateAllFarmerBalances(
  farmers: Farmer[],
  advances: AdvanceRecord[]
): Farmer[] {
  return farmers.map((f) => ({
    ...f,
    total_pending_advance: computeFarmerPendingAdvance(f.id, advances),
  }));
}
