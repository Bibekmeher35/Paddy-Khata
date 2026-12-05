import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AdvanceRecord,
  AuthSession,
  BusinessSettings,
  Farmer,
  PendingMutation,
  ProcurementRecord,
} from '../types';

const KEYS = {
  FARMERS: 'paddy_khata:farmers:v1',
  ADVANCES: 'paddy_khata:advances:v1',
  PROCUREMENTS: 'paddy_khata:procurements:v1',
  SETTINGS: 'paddy_khata:settings:v1',
  QUEUE: 'paddy_khata:sync_queue:v1',
  SESSION: 'paddy_khata:auth_session:v1',
  DEMO_SEEDED: 'paddy_khata:demo_seeded:v1',
};

export const DEFAULT_SETTINGS: BusinessSettings = {
  id: 1,
  business_name: 'GreenGrain Paddy Procurement',
  collector_name: 'Rajesh Verma',
  collector_phone: '9876500001',
  business_address: 'Mandi Road, Ward 4, Raipur District',
  currency_symbol: '₹',
  default_tare_weight_kg: 0.5,
  default_rate_per_kg: 23,
  updated_at: new Date().toISOString(),
};

export interface LocalDataSnapshot {
  farmers: Farmer[];
  advances: AdvanceRecord[];
  procurements: ProcurementRecord[];
  settings: BusinessSettings;
}

function createInitialDemoSnapshot(): LocalDataSnapshot {
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();
  const daysAgo = (d: number, hOffset = 0) =>
    new Date(now - (d * 24 + hOffset) * 3600 * 1000).toISOString();

  const f1Id = '11111111-1111-4111-8111-111111111101';
  const f2Id = '11111111-1111-4111-8111-111111111102';
  const f3Id = '11111111-1111-4111-8111-111111111103';

  const farmers: Farmer[] = [
    {
      id: f1Id,
      account_type: 'individual',
      primary_name: 'Rameshwar Patel',
      primary_phone: '9876543210',
      email: 'rameshwar.patel@example.com',
      joint_holders: [],
      address: 'Village Sonpur, Near Canal Gate, Block Kurud',
      notes: 'Swarna & IR-64 paddy grower',
      total_pending_advance: 5000,
      created_at: daysAgo(30),
      updated_at: daysAgo(2),
    },
    {
      id: f2Id,
      account_type: 'joint',
      primary_name: 'Mahesh Kumar Sahu',
      primary_phone: '9826112233',
      email: null,
      joint_holders: [
        { name: 'Suresh Kumar Sahu', phone: '9826112244' },
        { name: 'Dinesh Sahu', phone: '9826112255' },
      ],
      address: 'Village Nawapara, Post Office Lane, Dhamtari',
      notes: 'Joint family farm (18 acres)',
      total_pending_advance: 6500,
      created_at: daysAgo(45),
      updated_at: daysAgo(1),
    },
    {
      id: f3Id,
      account_type: 'individual',
      primary_name: 'Kamla Devi Yadav',
      primary_phone: '9755001122',
      email: null,
      joint_holders: [],
      address: 'Village Bhatgaon, Main Chowk',
      notes: 'Account settled on last delivery',
      total_pending_advance: 0,
      created_at: daysAgo(25),
      updated_at: hoursAgo(4),
    },
  ];

  const advances: AdvanceRecord[] = [
    {
      id: '22222222-2222-4222-8222-222222222201',
      farmer_id: f1Id,
      recorded_at: daysAgo(18, 3),
      amount: 3000,
      category: 'Fertilizer',
      reason: '4 bags DAP + 4 bags Urea for Kharif paddy',
      type: 'debit',
      created_at: daysAgo(18, 3),
    },
    {
      id: '22222222-2222-4222-8222-222222222202',
      farmer_id: f1Id,
      recorded_at: daysAgo(12, 5),
      amount: 2000,
      category: 'Seeds',
      reason: 'Swarna MTU-7029 certified paddy seed (60 kg)',
      type: 'debit',
      created_at: daysAgo(12, 5),
    },
    {
      id: '22222222-2222-4222-8222-222222222203',
      farmer_id: f2Id,
      recorded_at: daysAgo(20, 2),
      amount: 5500,
      category: 'Tractor/Labor',
      reason: 'Rotavator ploughing & transplantation labor advance',
      type: 'debit',
      created_at: daysAgo(20, 2),
    },
    {
      id: '22222222-2222-4222-8222-222222222204',
      farmer_id: f2Id,
      recorded_at: daysAgo(8, 4),
      amount: 3500,
      category: 'Cash Advance',
      reason: 'Harvesting & gunny bag preparation cash',
      type: 'debit',
      created_at: daysAgo(8, 4),
    },
    {
      id: '22222222-2222-4222-8222-222222222205',
      farmer_id: f2Id,
      recorded_at: daysAgo(2, 1),
      amount: 2500,
      category: 'Other',
      reason: 'Adjusted from Rice Weigh-In (5 bags, 248.5 kg net)',
      type: 'credit',
      procurement_id: '33333333-3333-4333-8333-333333333301',
      created_at: daysAgo(2, 1),
    },
    {
      id: '22222222-2222-4222-8222-222222222206',
      farmer_id: f3Id,
      recorded_at: daysAgo(15, 2),
      amount: 4000,
      category: 'Pesticides',
      reason: 'Stem borer spray & micronutrients',
      type: 'debit',
      created_at: daysAgo(15, 2),
    },
    {
      id: '22222222-2222-4222-8222-222222222207',
      farmer_id: f3Id,
      recorded_at: hoursAgo(3),
      amount: 4000,
      category: 'Other',
      reason: 'Adjusted from Rice Weigh-In (6 bags, 297 kg net)',
      type: 'credit',
      procurement_id: '33333333-3333-4333-8333-333333333302',
      created_at: hoursAgo(3),
    },
  ];

  const procurements: ProcurementRecord[] = [
    {
      id: '33333333-3333-4333-8333-333333333301',
      farmer_id: f2Id,
      recorded_at: daysAgo(2, 1),
      paddy_variety: 'Sona Masoori',
      packet_weights: [50.2, 49.8, 51.0, 50.5, 49.5],
      total_bags: 5,
      gross_weight_kg: 251,
      tare_weight_per_bag_kg: 0.5,
      moisture_deduction_kg: 0,
      net_weight_kg: 248.5,
      rate_per_kg: 24,
      gross_earnings: 5964,
      advance_deducted: 2500,
      net_payable: 3464,
      cash_paid_now: 3464,
      remaining_balance_after: 6500,
      notes: 'Dry grain, clean quality',
      created_at: daysAgo(2, 1),
    },
    {
      id: '33333333-3333-4333-8333-333333333302',
      farmer_id: f3Id,
      recorded_at: hoursAgo(3),
      paddy_variety: 'Swarna (MTU-7029)',
      packet_weights: [50.0, 50.4, 49.6, 50.2, 49.8, 50.0],
      total_bags: 6,
      gross_weight_kg: 300,
      tare_weight_per_bag_kg: 0.5,
      moisture_deduction_kg: 0,
      net_weight_kg: 297,
      rate_per_kg: 23,
      gross_earnings: 6831,
      advance_deducted: 4000,
      net_payable: 2831,
      cash_paid_now: 2831,
      remaining_balance_after: 0,
      notes: 'Full advance cleared on weigh-in',
      created_at: hoursAgo(3),
    },
  ];

  return {
    farmers,
    advances,
    procurements,
    settings: DEFAULT_SETTINGS,
  };
}

export async function loadLocalSnapshot(seedIfEmpty: boolean): Promise<LocalDataSnapshot> {
  const [fRaw, aRaw, pRaw, sRaw, seeded] = await Promise.all([
    AsyncStorage.getItem(KEYS.FARMERS),
    AsyncStorage.getItem(KEYS.ADVANCES),
    AsyncStorage.getItem(KEYS.PROCUREMENTS),
    AsyncStorage.getItem(KEYS.SETTINGS),
    AsyncStorage.getItem(KEYS.DEMO_SEEDED),
  ]);

  if (seedIfEmpty && !fRaw && !seeded) {
    const demo = createInitialDemoSnapshot();
    await saveLocalSnapshot(demo);
    await AsyncStorage.setItem(KEYS.DEMO_SEEDED, '1');
    return demo;
  }

  return {
    farmers: fRaw ? (JSON.parse(fRaw) as Farmer[]) : [],
    advances: aRaw ? (JSON.parse(aRaw) as AdvanceRecord[]) : [],
    procurements: pRaw ? (JSON.parse(pRaw) as ProcurementRecord[]) : [],
    settings: sRaw ? (JSON.parse(sRaw) as BusinessSettings) : DEFAULT_SETTINGS,
  };
}

export async function saveLocalSnapshot(snapshot: Partial<LocalDataSnapshot>): Promise<void> {
  const ops: Promise<void>[] = [];
  if (snapshot.farmers) ops.push(AsyncStorage.setItem(KEYS.FARMERS, JSON.stringify(snapshot.farmers)));
  if (snapshot.advances) ops.push(AsyncStorage.setItem(KEYS.ADVANCES, JSON.stringify(snapshot.advances)));
  if (snapshot.procurements) {
    ops.push(AsyncStorage.setItem(KEYS.PROCUREMENTS, JSON.stringify(snapshot.procurements)));
  }
  if (snapshot.settings) {
    ops.push(AsyncStorage.setItem(KEYS.SETTINGS, JSON.stringify(snapshot.settings)));
  }
  await Promise.all(ops);
}

export async function loadPendingQueue(): Promise<PendingMutation[]> {
  const raw = await AsyncStorage.getItem(KEYS.QUEUE);
  return raw ? (JSON.parse(raw) as PendingMutation[]) : [];
}

export async function savePendingQueue(queue: PendingMutation[]): Promise<void> {
  await AsyncStorage.setItem(KEYS.QUEUE, JSON.stringify(queue));
}

export async function loadSavedAuthSession(): Promise<AuthSession | null> {
  const raw = await AsyncStorage.getItem(KEYS.SESSION);
  return raw ? (JSON.parse(raw) as AuthSession) : null;
}

export async function saveAuthSession(session: AuthSession | null): Promise<void> {
  if (!session) {
    await AsyncStorage.removeItem(KEYS.SESSION);
    return;
  }
  await AsyncStorage.setItem(KEYS.SESSION, JSON.stringify(session));
}
