import {
  AdvanceRecord,
  BusinessSettings,
  Farmer,
  PendingMutation,
  ProcurementRecord,
} from '../types';
import { DEFAULT_SETTINGS, LocalDataSnapshot } from './storage';
import { supabase } from './supabase';

function parseFarmerRow(row: Record<string, unknown>): Farmer {
  return {
    id: String(row.id),
    account_type: row.account_type === 'joint' ? 'joint' : 'individual',
    primary_name: String(row.primary_name ?? ''),
    primary_phone: String(row.primary_phone ?? ''),
    email: row.email ? String(row.email) : null,
    joint_holders: Array.isArray(row.joint_holders)
      ? row.joint_holders.map((h: Record<string, unknown>) => ({
          name: String(h.name ?? ''),
          phone: String(h.phone ?? ''),
        }))
      : [],
    address: String(row.address ?? ''),
    notes: row.notes ? String(row.notes) : null,
    total_pending_advance: Number(row.total_pending_advance ?? 0),
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function parseAdvanceRow(row: Record<string, unknown>): AdvanceRecord {
  return {
    id: String(row.id),
    farmer_id: String(row.farmer_id),
    recorded_at: String(row.recorded_at ?? new Date().toISOString()),
    amount: Number(row.amount ?? 0),
    category: (row.category as AdvanceRecord['category']) || 'Other',
    reason: String(row.reason ?? ''),
    type: row.type === 'credit' ? 'credit' : 'debit',
    procurement_id: row.procurement_id ? String(row.procurement_id) : null,
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function parseProcurementRow(row: Record<string, unknown>): ProcurementRecord {
  return {
    id: String(row.id),
    farmer_id: String(row.farmer_id),
    recorded_at: String(row.recorded_at ?? new Date().toISOString()),
    paddy_variety: row.paddy_variety ? String(row.paddy_variety) : null,
    packet_weights: Array.isArray(row.packet_weights)
      ? row.packet_weights.map((n) => Number(n))
      : [],
    total_bags: Number(row.total_bags ?? 0),
    gross_weight_kg: Number(row.gross_weight_kg ?? 0),
    tare_weight_per_bag_kg: Number(row.tare_weight_per_bag_kg ?? 0),
    moisture_deduction_kg: Number(row.moisture_deduction_kg ?? 0),
    net_weight_kg: Number(row.net_weight_kg ?? 0),
    rate_per_kg: Number(row.rate_per_kg ?? 0),
    gross_earnings: Number(row.gross_earnings ?? 0),
    advance_deducted: Number(row.advance_deducted ?? 0),
    net_payable: Number(row.net_payable ?? 0),
    cash_paid_now: Number(row.cash_paid_now ?? 0),
    remaining_balance_after: Number(row.remaining_balance_after ?? 0),
    notes: row.notes ? String(row.notes) : null,
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function parseSettingsRow(row: Record<string, unknown> | null): BusinessSettings {
  if (!row) return DEFAULT_SETTINGS;
  return {
    id: Number(row.id ?? 1),
    business_name: String(row.business_name ?? DEFAULT_SETTINGS.business_name),
    collector_name: String(row.collector_name ?? DEFAULT_SETTINGS.collector_name),
    collector_phone: String(row.collector_phone ?? ''),
    business_address: String(row.business_address ?? ''),
    currency_symbol: String(row.currency_symbol ?? '₹'),
    default_tare_weight_kg: Number(row.default_tare_weight_kg ?? 0.5),
    default_rate_per_kg: Number(row.default_rate_per_kg ?? 23),
    updated_at: String(row.updated_at ?? new Date().toISOString()),
  };
}

export async function fetchAllFromSupabase(): Promise<LocalDataSnapshot> {
  if (!supabase) {
    throw new Error('Supabase is not configured');
  }

  const [farmersRes, advancesRes, procsRes, settingsRes] = await Promise.all([
    supabase.from('farmers').select('*').order('primary_name', { ascending: true }),
    supabase.from('advances').select('*').order('recorded_at', { ascending: false }),
    supabase.from('procurements').select('*').order('recorded_at', { ascending: false }),
    supabase.from('business_settings').select('*').eq('id', 1).maybeSingle(),
  ]);

  if (farmersRes.error) throw farmersRes.error;
  if (advancesRes.error) throw advancesRes.error;
  if (procsRes.error) throw procsRes.error;
  if (settingsRes.error) throw settingsRes.error;

  return {
    farmers: (farmersRes.data ?? []).map((r) => parseFarmerRow(r as Record<string, unknown>)),
    advances: (advancesRes.data ?? []).map((r) => parseAdvanceRow(r as Record<string, unknown>)),
    procurements: (procsRes.data ?? []).map((r) =>
      parseProcurementRow(r as Record<string, unknown>)
    ),
    settings: parseSettingsRow((settingsRes.data as Record<string, unknown>) ?? null),
  };
}

export interface FarmerPortalLookupResponse {
  farmer: Farmer;
  matchedHolderName: string;
  advances: AdvanceRecord[];
  procurements: ProcurementRecord[];
  settings: BusinessSettings;
}

export async function lookupFarmerPortalSupabase(
  identifier: string
): Promise<FarmerPortalLookupResponse | null> {
  if (!supabase) return null;

  const { data, error } = await supabase.rpc('farmer_portal_login', {
    p_identifier: identifier.trim(),
  });

  if (error) throw error;
  if (!data) return null;

  const payload = data as {
    farmer: Record<string, unknown>;
    matched_holder_name: string;
    advances: Record<string, unknown>[];
    procurements: Record<string, unknown>[];
    settings: Record<string, unknown> | null;
  };

  return {
    farmer: parseFarmerRow(payload.farmer),
    matchedHolderName: payload.matched_holder_name || String(payload.farmer.primary_name ?? ''),
    advances: (payload.advances ?? []).map(parseAdvanceRow),
    procurements: (payload.procurements ?? []).map(parseProcurementRow),
    settings: parseSettingsRow(payload.settings),
  };
}

export async function executeMutationOnSupabase(mutation: PendingMutation): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase client unavailable');
  }

  switch (mutation.operation) {
    case 'UPSERT_FARMER': {
      const f = mutation.payload;
      const { error } = await supabase.from('farmers').upsert({
        id: f.id,
        account_type: f.account_type,
        primary_name: f.primary_name,
        primary_phone: f.primary_phone,
        email: f.email || null,
        joint_holders: f.account_type === 'joint' ? f.joint_holders : [],
        address: f.address,
        notes: f.notes || null,
        created_at: f.created_at,
      });
      if (error) throw error;
      return;
    }

    case 'DELETE_FARMER': {
      const { error } = await supabase
        .from('farmers')
        .delete()
        .eq('id', mutation.payload.id);
      if (error) throw error;
      return;
    }

    case 'INSERT_ADVANCE': {
      const a = mutation.payload;
      const { error } = await supabase.from('advances').insert({
        id: a.id,
        farmer_id: a.farmer_id,
        recorded_at: a.recorded_at,
        amount: a.amount,
        category: a.category,
        reason: a.reason,
        type: a.type,
        procurement_id: a.procurement_id || null,
        created_at: a.created_at,
      });
      if (error) throw error;
      return;
    }

    case 'DELETE_ADVANCE': {
      const { error } = await supabase
        .from('advances')
        .delete()
        .eq('id', mutation.payload.id);
      if (error) throw error;
      return;
    }

    case 'INSERT_PROCUREMENT': {
      const p = mutation.payload;
      const { error } = await supabase.rpc('record_procurement_atomic', {
        p_id: p.id,
        p_farmer_id: p.farmer_id,
        p_recorded_at: p.recorded_at,
        p_paddy_variety: p.paddy_variety || null,
        p_packet_weights: p.packet_weights,
        p_total_bags: p.total_bags,
        p_gross_weight_kg: p.gross_weight_kg,
        p_tare_weight_per_bag_kg: p.tare_weight_per_bag_kg,
        p_moisture_deduction_kg: p.moisture_deduction_kg,
        p_net_weight_kg: p.net_weight_kg,
        p_rate_per_kg: p.rate_per_kg,
        p_gross_earnings: p.gross_earnings,
        p_advance_deducted: p.advance_deducted,
        p_net_payable: p.net_payable,
        p_cash_paid_now: p.cash_paid_now,
        p_remaining_balance_after: p.remaining_balance_after,
        p_notes: p.notes || null,
      });
      if (error) throw error;
      return;
    }

    case 'DELETE_PROCUREMENT': {
      const { error } = await supabase
        .from('procurements')
        .delete()
        .eq('id', mutation.payload.id);
      if (error) throw error;
      return;
    }

    case 'UPDATE_SETTINGS': {
      const s = mutation.payload;
      const { error } = await supabase.from('business_settings').upsert({
        id: 1,
        business_name: s.business_name,
        collector_name: s.collector_name,
        collector_phone: s.collector_phone,
        business_address: s.business_address,
        currency_symbol: s.currency_symbol,
        default_tare_weight_kg: s.default_tare_weight_kg,
        default_rate_per_kg: s.default_rate_per_kg,
      });
      if (error) throw error;
      return;
    }
  }
}
