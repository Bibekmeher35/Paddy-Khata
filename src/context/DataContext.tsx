import NetInfo from '@react-native-community/netinfo';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AccountType,
  AdvanceCategory,
  AdvanceRecord,
  AdvanceType,
  BusinessSettings,
  Farmer,
  JointHolder,
  PendingMutation,
  ProcurementRecord,
  SyncState,
} from '../types';
import {
  executeMutationOnSupabase,
  fetchAllFromSupabase,
  lookupFarmerPortalSupabase,
} from '../services/database';
import {
  DEFAULT_SETTINGS,
  loadLocalSnapshot,
  loadPendingQueue,
  saveLocalSnapshot,
  savePendingQueue,
} from '../services/storage';
import { isSupabaseConfigured, supabase } from '../services/supabase';
import { recalculateAllFarmerBalances } from '../utils/calculations';
import { generateUuid } from '../utils/uuid';
import { useAuth } from './AuthContext';

export interface SaveFarmerInput {
  id?: string;
  account_type: AccountType;
  primary_name: string;
  primary_phone: string;
  email?: string;
  joint_holders: JointHolder[];
  address: string;
  notes?: string;
}

export interface RecordAdvanceInput {
  farmer_id: string;
  recorded_at: string;
  amount: number;
  category: AdvanceCategory;
  reason: string;
  type: AdvanceType;
}

export interface RecordProcurementInput {
  farmer_id: string;
  recorded_at: string;
  paddy_variety?: string;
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
  notes?: string;
}

interface DataContextValue {
  farmers: Farmer[];
  advances: AdvanceRecord[];
  procurements: ProcurementRecord[];
  settings: BusinessSettings;
  isLoadingData: boolean;
  isRefreshing: boolean;
  isOnline: boolean;
  syncState: SyncState;
  pendingQueueCount: number;
  lastSyncError: string | null;
  refreshData: () => Promise<void>;
  pullToRefresh: () => Promise<void>;
  syncNow: () => Promise<void>;
  saveFarmer: (input: SaveFarmerInput) => Promise<Farmer>;
  removeFarmer: (farmerId: string) => Promise<void>;
  recordAdvance: (input: RecordAdvanceInput) => Promise<AdvanceRecord>;
  removeAdvance: (advanceId: string) => Promise<void>;
  recordProcurement: (input: RecordProcurementInput) => Promise<ProcurementRecord>;
  removeProcurement: (procurementId: string) => Promise<void>;
  saveBusinessSettings: (next: Partial<BusinessSettings>) => Promise<BusinessSettings>;
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [advances, setAdvances] = useState<AdvanceRecord[]>([]);
  const [procurements, setProcurements] = useState<ProcurementRecord[]>([]);
  const [settings, setSettings] = useState<BusinessSettings>(DEFAULT_SETTINGS);
  const [pendingQueue, setPendingQueue] = useState<PendingMutation[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);

  const syncingRef = useRef(false);
  const pendingQueueRef = useRef<PendingMutation[]>([]);
  const isOnlineRef = useRef(true);
  const sessionRef = useRef(session);

  pendingQueueRef.current = pendingQueue;
  isOnlineRef.current = isOnline;
  sessionRef.current = session;

  // Monitor live connectivity without triggering UI refreshes
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected) && state.isInternetReachable !== false;
      isOnlineRef.current = online;
      setIsOnline(online);
    });
    NetInfo.fetch().then((state) => {
      const online = Boolean(state.isConnected) && state.isInternetReachable !== false;
      isOnlineRef.current = online;
      setIsOnline(online);
    });
    return () => unsubscribe();
  }, []);

  const flushQueue = useCallback(
    async (queueToFlush?: PendingMutation[]): Promise<PendingMutation[]> => {
      const activeSession = sessionRef.current;
      if (
        !supabase ||
        !isSupabaseConfigured ||
        activeSession?.mode !== 'supabase' ||
        activeSession.role !== 'collector'
      ) {
        return queueToFlush ?? pendingQueueRef.current;
      }
      if (syncingRef.current) return queueToFlush ?? pendingQueueRef.current;

      syncingRef.current = true;
      setIsSyncing(true);
      setLastSyncError(null);

      const currentQueue = queueToFlush ?? (await loadPendingQueue());
      if (currentQueue.length === 0) {
        syncingRef.current = false;
        setIsSyncing(false);
        return [];
      }

      const remaining: PendingMutation[] = [];

      try {
        for (let i = 0; i < currentQueue.length; i++) {
          const item = currentQueue[i];
          try {
            await executeMutationOnSupabase(item);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Sync failed';
            setLastSyncError(msg);
            remaining.push(...currentQueue.slice(i));
            break;
          }
        }
        await savePendingQueue(remaining);
        pendingQueueRef.current = remaining;
        setPendingQueue(remaining);
        return remaining;
      } finally {
        syncingRef.current = false;
        setIsSyncing(false);
      }
    },
    []
  );

  const performLoad = useCallback(
    async (mode: 'initial' | 'pull') => {
      const activeSession = sessionRef.current;
      if (!activeSession) {
        setFarmers([]);
        setAdvances([]);
        setProcurements([]);
        setIsLoadingData(false);
        setIsRefreshing(false);
        return;
      }

      if (mode === 'initial') {
        setIsLoadingData(true);
      } else {
        setIsRefreshing(true);
      }

      try {
        const storedQueue = await loadPendingQueue();
        pendingQueueRef.current = storedQueue;
        setPendingQueue(storedQueue);

        const local = await loadLocalSnapshot(activeSession.mode === 'local');
        setFarmers(local.farmers);
        setAdvances(local.advances);
        setProcurements(local.procurements);
        setSettings(local.settings);

        if (
          activeSession.mode === 'supabase' &&
          isSupabaseConfigured &&
          supabase &&
          isOnlineRef.current
        ) {
          if (activeSession.role === 'collector') {
            const remaining = await flushQueue(storedQueue);
            if (remaining.length === 0) {
              const remote = await fetchAllFromSupabase();
              setFarmers(remote.farmers);
              setAdvances(remote.advances);
              setProcurements(remote.procurements);
              setSettings(remote.settings);
              await saveLocalSnapshot(remote);
              setLastSyncError(null);
            }
          } else if (
            activeSession.role === 'farmer' &&
            activeSession.matchedIdentifier
          ) {
            const portalData = await lookupFarmerPortalSupabase(
              activeSession.matchedIdentifier
            );
            if (portalData) {
              const nextFarmers = [portalData.farmer];
              setFarmers(nextFarmers);
              setAdvances(portalData.advances);
              setProcurements(portalData.procurements);
              setSettings(portalData.settings);
              await saveLocalSnapshot({
                farmers: nextFarmers,
                advances: portalData.advances,
                procurements: portalData.procurements,
                settings: portalData.settings,
              });
              setLastSyncError(null);
            }
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not refresh cloud data';
        setLastSyncError(msg);
      } finally {
        setIsLoadingData(false);
        setIsRefreshing(false);
      }
    },
    [flushQueue]
  );

  // Load data once per authenticated session change (no auto-refresh loops)
  const sessionKey = session
    ? `${session.role}:${session.mode}:${session.userId ?? ''}:${session.farmerId ?? ''}`
    : 'none';

  useEffect(() => {
    performLoad('initial');
  }, [performLoad, sessionKey]);

  // Silently flush queued offline writes when connectivity returns (without refreshing UI)
  useEffect(() => {
    if (
      isOnline &&
      pendingQueueRef.current.length > 0 &&
      session?.mode === 'supabase' &&
      session.role === 'collector'
    ) {
      flushQueue();
    }
  }, [flushQueue, isOnline, session?.mode, session?.role]);

  const refreshData = useCallback(async () => {
    await performLoad('initial');
  }, [performLoad]);

  const pullToRefresh = useCallback(async () => {
    await performLoad('pull');
  }, [performLoad]);

  const enqueueAndTrySync = useCallback(
    async (mutation: PendingMutation) => {
      const activeSession = sessionRef.current;
      if (activeSession?.mode !== 'supabase' || !isSupabaseConfigured || !supabase) {
        return;
      }

      if (isOnlineRef.current && pendingQueueRef.current.length === 0) {
        try {
          setIsSyncing(true);
          await executeMutationOnSupabase(mutation);
          setLastSyncError(null);
          return;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Network error; queued offline';
          setLastSyncError(msg);
        } finally {
          setIsSyncing(false);
        }
      }

      const nextQueue = [...pendingQueueRef.current, mutation];
      pendingQueueRef.current = nextQueue;
      setPendingQueue(nextQueue);
      await savePendingQueue(nextQueue);
    },
    []
  );

  const syncNow = useCallback(async () => {
    if (sessionRef.current?.mode !== 'supabase') {
      await performLoad('pull');
      return;
    }
    const remaining = await flushQueue();
    if (remaining.length === 0) {
      await performLoad('pull');
    }
  }, [flushQueue, performLoad]);

  const saveFarmer = useCallback(
    async (input: SaveFarmerInput): Promise<Farmer> => {
      const nowIso = new Date().toISOString();
      const existing = input.id ? farmers.find((f) => f.id === input.id) : undefined;
      const farmer: Farmer = {
        id: existing?.id ?? generateUuid(),
        account_type: input.account_type,
        primary_name: input.primary_name.trim(),
        primary_phone: input.primary_phone.trim(),
        email: input.email?.trim() ? input.email.trim() : null,
        joint_holders:
          input.account_type === 'joint'
            ? input.joint_holders
                .map((h) => ({ name: h.name.trim(), phone: h.phone.trim() }))
                .filter((h) => h.name && h.phone)
            : [],
        address: input.address.trim(),
        notes: input.notes?.trim() ? input.notes.trim() : null,
        total_pending_advance: existing?.total_pending_advance ?? 0,
        created_at: existing?.created_at ?? nowIso,
        updated_at: nowIso,
      };

      const nextFarmers = existing
        ? farmers.map((f) => (f.id === farmer.id ? farmer : f))
        : [...farmers, farmer].sort((a, b) =>
            a.primary_name.localeCompare(b.primary_name)
          );

      setFarmers(nextFarmers);
      await saveLocalSnapshot({ farmers: nextFarmers });

      await enqueueAndTrySync({
        id: generateUuid(),
        created_at: nowIso,
        operation: 'UPSERT_FARMER',
        payload: farmer,
      });

      return farmer;
    },
    [enqueueAndTrySync, farmers]
  );

  const removeFarmer = useCallback(
    async (farmerId: string) => {
      const nowIso = new Date().toISOString();
      const nextFarmers = farmers.filter((f) => f.id !== farmerId);
      const nextAdvances = advances.filter((a) => a.farmer_id !== farmerId);
      const nextProcurements = procurements.filter((p) => p.farmer_id !== farmerId);

      setFarmers(nextFarmers);
      setAdvances(nextAdvances);
      setProcurements(nextProcurements);
      await saveLocalSnapshot({
        farmers: nextFarmers,
        advances: nextAdvances,
        procurements: nextProcurements,
      });

      await enqueueAndTrySync({
        id: generateUuid(),
        created_at: nowIso,
        operation: 'DELETE_FARMER',
        payload: { id: farmerId },
      });
    },
    [advances, enqueueAndTrySync, farmers, procurements]
  );

  const recordAdvance = useCallback(
    async (input: RecordAdvanceInput): Promise<AdvanceRecord> => {
      const nowIso = new Date().toISOString();
      const record: AdvanceRecord = {
        id: generateUuid(),
        farmer_id: input.farmer_id,
        recorded_at: input.recorded_at || nowIso,
        amount: Math.max(0.01, Number(input.amount)),
        category: input.category,
        reason: input.reason.trim(),
        type: input.type,
        procurement_id: null,
        created_at: nowIso,
        updated_at: nowIso,
      };

      const nextAdvances = [record, ...advances].sort(
        (a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime()
      );
      const nextFarmers = recalculateAllFarmerBalances(farmers, nextAdvances);

      setAdvances(nextAdvances);
      setFarmers(nextFarmers);
      await saveLocalSnapshot({ advances: nextAdvances, farmers: nextFarmers });

      await enqueueAndTrySync({
        id: generateUuid(),
        created_at: nowIso,
        operation: 'INSERT_ADVANCE',
        payload: record,
      });

      return record;
    },
    [advances, enqueueAndTrySync, farmers]
  );

  const removeAdvance = useCallback(
    async (advanceId: string) => {
      const target = advances.find((a) => a.id === advanceId);
      if (!target) return;
      const nowIso = new Date().toISOString();
      const nextAdvances = advances.filter((a) => a.id !== advanceId);
      const nextFarmers = recalculateAllFarmerBalances(farmers, nextAdvances);

      setAdvances(nextAdvances);
      setFarmers(nextFarmers);
      await saveLocalSnapshot({ advances: nextAdvances, farmers: nextFarmers });

      await enqueueAndTrySync({
        id: generateUuid(),
        created_at: nowIso,
        operation: 'DELETE_ADVANCE',
        payload: { id: advanceId, farmer_id: target.farmer_id },
      });
    },
    [advances, enqueueAndTrySync, farmers]
  );

  const recordProcurement = useCallback(
    async (input: RecordProcurementInput): Promise<ProcurementRecord> => {
      const nowIso = new Date().toISOString();
      const proc: ProcurementRecord = {
        id: generateUuid(),
        farmer_id: input.farmer_id,
        recorded_at: input.recorded_at || nowIso,
        paddy_variety: input.paddy_variety?.trim() || null,
        packet_weights: input.packet_weights,
        total_bags: input.total_bags,
        gross_weight_kg: input.gross_weight_kg,
        tare_weight_per_bag_kg: input.tare_weight_per_bag_kg,
        moisture_deduction_kg: input.moisture_deduction_kg,
        net_weight_kg: input.net_weight_kg,
        rate_per_kg: input.rate_per_kg,
        gross_earnings: input.gross_earnings,
        advance_deducted: input.advance_deducted,
        net_payable: input.net_payable,
        cash_paid_now: input.cash_paid_now,
        remaining_balance_after: input.remaining_balance_after,
        notes: input.notes?.trim() || null,
        created_at: nowIso,
        updated_at: nowIso,
      };

      const nextProcurements = [proc, ...procurements].sort(
        (a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime()
      );

      let nextAdvances = advances;
      if (proc.advance_deducted > 0) {
        const creditEntry: AdvanceRecord = {
          id: generateUuid(),
          farmer_id: proc.farmer_id,
          recorded_at: proc.recorded_at,
          amount: proc.advance_deducted,
          category: 'Other',
          reason: `Adjusted from Rice Weigh-In (${proc.total_bags} bags, ${proc.net_weight_kg.toFixed(2)} kg net)`,
          type: 'credit',
          procurement_id: proc.id,
          created_at: nowIso,
          updated_at: nowIso,
        };
        nextAdvances = [creditEntry, ...advances].sort(
          (a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime()
        );
      }

      const nextFarmers = recalculateAllFarmerBalances(farmers, nextAdvances);

      setProcurements(nextProcurements);
      setAdvances(nextAdvances);
      setFarmers(nextFarmers);
      await saveLocalSnapshot({
        procurements: nextProcurements,
        advances: nextAdvances,
        farmers: nextFarmers,
      });

      await enqueueAndTrySync({
        id: generateUuid(),
        created_at: nowIso,
        operation: 'INSERT_PROCUREMENT',
        payload: proc,
      });

      return proc;
    },
    [advances, enqueueAndTrySync, farmers, procurements]
  );

  const removeProcurement = useCallback(
    async (procurementId: string) => {
      const target = procurements.find((p) => p.id === procurementId);
      if (!target) return;
      const nowIso = new Date().toISOString();

      const nextProcurements = procurements.filter((p) => p.id !== procurementId);
      const nextAdvances = advances.filter((a) => a.procurement_id !== procurementId);
      const nextFarmers = recalculateAllFarmerBalances(farmers, nextAdvances);

      setProcurements(nextProcurements);
      setAdvances(nextAdvances);
      setFarmers(nextFarmers);
      await saveLocalSnapshot({
        procurements: nextProcurements,
        advances: nextAdvances,
        farmers: nextFarmers,
      });

      await enqueueAndTrySync({
        id: generateUuid(),
        created_at: nowIso,
        operation: 'DELETE_PROCUREMENT',
        payload: { id: procurementId, farmer_id: target.farmer_id },
      });
    },
    [advances, enqueueAndTrySync, farmers, procurements]
  );

  const saveBusinessSettings = useCallback(
    async (next: Partial<BusinessSettings>): Promise<BusinessSettings> => {
      const nowIso = new Date().toISOString();
      const updated: BusinessSettings = {
        ...settings,
        ...next,
        id: 1,
        updated_at: nowIso,
      };
      setSettings(updated);
      await saveLocalSnapshot({ settings: updated });

      await enqueueAndTrySync({
        id: generateUuid(),
        created_at: nowIso,
        operation: 'UPDATE_SETTINGS',
        payload: updated,
      });

      return updated;
    },
    [enqueueAndTrySync, settings]
  );

  const syncState: SyncState = useMemo(() => {
    if (session?.mode !== 'supabase' || !isSupabaseConfigured) {
      return 'local_only';
    }
    if (isSyncing) return 'syncing';
    if (!isOnline || pendingQueue.length > 0) return 'offline_pending';
    return 'synced';
  }, [isOnline, isSyncing, pendingQueue.length, session?.mode]);

  return (
    <DataContext.Provider
      value={{
        farmers,
        advances,
        procurements,
        settings,
        isLoadingData,
        isRefreshing,
        isOnline,
        syncState,
        pendingQueueCount: pendingQueue.length,
        lastSyncError,
        refreshData,
        pullToRefresh,
        syncNow,
        saveFarmer,
        removeFarmer,
        recordAdvance,
        removeAdvance,
        recordProcurement,
        removeProcurement,
        saveBusinessSettings,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) {
    throw new Error('useAuth/useData must be used inside DataProvider');
  }
  return ctx;
}
