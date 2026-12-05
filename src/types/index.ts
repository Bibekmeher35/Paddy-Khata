export type AccountType = 'individual' | 'joint';

export interface JointHolder {
  name: string;
  phone: string;
}

export interface Farmer {
  id: string;
  account_type: AccountType;
  primary_name: string;
  primary_phone: string;
  email?: string | null;
  joint_holders: JointHolder[];
  address: string;
  notes?: string | null;
  total_pending_advance: number;
  created_at: string;
  updated_at?: string;
}

export type AdvanceCategory =
  | 'Seeds'
  | 'Fertilizer'
  | 'Pesticides'
  | 'Tractor/Labor'
  | 'Cash Advance'
  | 'Other';

export type AdvanceType = 'debit' | 'credit';

export interface AdvanceRecord {
  id: string;
  farmer_id: string;
  recorded_at: string; // ISO 8601 Date & Time
  amount: number;
  category: AdvanceCategory;
  reason: string;
  type: AdvanceType;
  procurement_id?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface ProcurementRecord {
  id: string;
  farmer_id: string;
  recorded_at: string; // ISO 8601 Date & Time
  paddy_variety?: string | null;
  packet_weights: number[];
  total_bags: number;
  gross_weight_kg: number;
  tare_weight_per_bag_kg: number;
  moisture_deduction_kg: number;
  net_weight_kg: number;
  rate_per_kg: number;
  gross_earnings: number;
  advance_deducted: number;
  net_payable: number;
  cash_paid_now: number;
  remaining_balance_after: number;
  notes?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface BusinessSettings {
  id: number;
  business_name: string;
  collector_name: string;
  collector_phone: string;
  business_address: string;
  currency_symbol: string;
  default_tare_weight_kg: number;
  default_rate_per_kg: number;
  updated_at: string;
}

export type UserRole = 'collector' | 'farmer';

export interface AuthSession {
  role: UserRole;
  mode: 'supabase' | 'local';
  userId?: string;
  email?: string;
  displayName: string;
  farmerId?: string;
  matchedHolderName?: string;
  matchedIdentifier?: string;
}

export type SyncState = 'synced' | 'syncing' | 'offline_pending' | 'local_only';

export type PendingMutation =
  | {
      id: string;
      created_at: string;
      operation: 'UPSERT_FARMER';
      payload: Farmer;
    }
  | {
      id: string;
      created_at: string;
      operation: 'DELETE_FARMER';
      payload: { id: string };
    }
  | {
      id: string;
      created_at: string;
      operation: 'INSERT_ADVANCE';
      payload: AdvanceRecord;
    }
  | {
      id: string;
      created_at: string;
      operation: 'DELETE_ADVANCE';
      payload: { id: string; farmer_id: string };
    }
  | {
      id: string;
      created_at: string;
      operation: 'INSERT_PROCUREMENT';
      payload: ProcurementRecord;
    }
  | {
      id: string;
      created_at: string;
      operation: 'DELETE_PROCUREMENT';
      payload: { id: string; farmer_id: string };
    }
  | {
      id: string;
      created_at: string;
      operation: 'UPDATE_SETTINGS';
      payload: BusinessSettings;
    };

export interface CombinedLedgerEntry {
  id: string;
  kind: 'procurement' | 'advance_debit' | 'advance_credit';
  farmer_id: string;
  recorded_at: string;
  title: string;
  subtitle: string;
  amount: number;
  procurement?: ProcurementRecord;
  advance?: AdvanceRecord;
}
