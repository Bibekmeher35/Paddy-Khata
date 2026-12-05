import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { AuthSession } from '../types';
import { lookupFarmerPortalSupabase } from '../services/database';
import {
  loadLocalSnapshot,
  loadSavedAuthSession,
  saveAuthSession,
  saveLocalSnapshot,
} from '../services/storage';
import { isSupabaseConfigured, supabase } from '../services/supabase';
import { matchFarmerByIdentifier } from '../utils/phone';

interface AuthContextValue {
  session: AuthSession | null;
  isAuthLoading: boolean;
  isSupabaseEnabled: boolean;
  loginCollectorWithSupabase: (email: string, password: string) => Promise<void>;
  loginCollectorLocalMode: () => Promise<void>;
  loginFarmerByContact: (identifier: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const saved = await loadSavedAuthSession();
        if (saved && mounted) {
          setSession(saved);
        } else if (supabase && isSupabaseConfigured) {
          const { data } = await supabase.auth.getSession();
          if (data.session?.user && mounted) {
            const nextSession: AuthSession = {
              role: 'collector',
              mode: 'supabase',
              userId: data.session.user.id,
              email: data.session.user.email ?? undefined,
              displayName: data.session.user.email ?? 'Collector',
            };
            setSession(nextSession);
            await saveAuthSession(nextSession);
          }
        }
      } finally {
        if (mounted) setIsAuthLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const loginCollectorWithSupabase = useCallback(
    async (email: string, password: string) => {
      if (!supabase || !isSupabaseConfigured) {
        throw new Error(
          'Supabase environment variables are not configured. Use Local Mode or add EXPO_PUBLIC_SUPABASE_URL & EXPO_PUBLIC_SUPABASE_ANON_KEY to .env.'
        );
      }

      const trimmedEmail = email.trim();
      if (!trimmedEmail || !password) {
        throw new Error('Please enter both email and password.');
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });
      if (error) throw error;
      if (!data.user) throw new Error('Authentication failed. No user returned.');

      const { data: roleRow, error: roleError } = await supabase
        .from('user_roles')
        .select('role, full_name')
        .eq('user_id', data.user.id)
        .maybeSingle();

      if (roleError) {
        await supabase.auth.signOut();
        throw new Error(
          `Could not verify collector role: ${roleError.message}. Ensure schema.sql is applied.`
        );
      }
      if (!roleRow || roleRow.role !== 'collector') {
        const missingUid = data.user.id;
        await supabase.auth.signOut();
        throw new Error(
          `Signed in, but this user is not yet listed as a Collector in public.user_roles. Run this in Supabase SQL Editor:\nINSERT INTO public.user_roles (user_id, role, full_name) VALUES ('${missingUid}', 'collector', 'Collector');`
        );
      }

      const nextSession: AuthSession = {
        role: 'collector',
        mode: 'supabase',
        userId: data.user.id,
        email: data.user.email ?? trimmedEmail,
        displayName: roleRow.full_name || data.user.email || 'Collector',
      };
      await saveAuthSession(nextSession);
      setSession(nextSession);
    },
    []
  );

  const loginCollectorLocalMode = useCallback(async () => {
    const snapshot = await loadLocalSnapshot(true);
    const nextSession: AuthSession = {
      role: 'collector',
      mode: 'local',
      displayName: snapshot.settings.collector_name || 'Collector (Offline Mode)',
    };
    await saveAuthSession(nextSession);
    setSession(nextSession);
  }, []);

  const loginFarmerByContact = useCallback(async (identifier: string) => {
    const trimmed = identifier.trim();
    if (!trimmed) {
      throw new Error('Please enter your registered Phone Number or Email.');
    }

    if (supabase && isSupabaseConfigured) {
      try {
        const res = await lookupFarmerPortalSupabase(trimmed);
        if (res) {
          await saveLocalSnapshot({
            farmers: [res.farmer],
            advances: res.advances,
            procurements: res.procurements,
            settings: res.settings,
          });
          const nextSession: AuthSession = {
            role: 'farmer',
            mode: 'supabase',
            displayName: res.matchedHolderName,
            farmerId: res.farmer.id,
            matchedHolderName: res.matchedHolderName,
            matchedIdentifier: trimmed,
          };
          await saveAuthSession(nextSession);
          setSession(nextSession);
          return;
        }
        throw new Error(
          'No farmer account found matching this phone number or email. Check with your collector.'
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : '';
        if (message.includes('No farmer account found')) {
          throw err;
        }
        // If offline, try cached local data before failing
        const cached = await loadLocalSnapshot(false);
        const offlineMatch = matchFarmerByIdentifier(cached.farmers, trimmed);
        if (!offlineMatch) {
          throw err;
        }
        const nextSession: AuthSession = {
          role: 'farmer',
          mode: 'supabase',
          displayName: offlineMatch.matchedHolderName,
          farmerId: offlineMatch.farmer.id,
          matchedHolderName: offlineMatch.matchedHolderName,
          matchedIdentifier: trimmed,
        };
        await saveAuthSession(nextSession);
        setSession(nextSession);
        return;
      }
    }

    // Local mode lookup (seeds demo accounts on first launch if empty)
    const snapshot = await loadLocalSnapshot(true);
    const match = matchFarmerByIdentifier(snapshot.farmers, trimmed);
    if (!match) {
      throw new Error(
        'No farmer account found for that phone number or email. (Demo phones: 9876543210, 9826112244, 9755001122)'
      );
    }

    const nextSession: AuthSession = {
      role: 'farmer',
      mode: 'local',
      displayName: match.matchedHolderName,
      farmerId: match.farmer.id,
      matchedHolderName: match.matchedHolderName,
      matchedIdentifier: trimmed,
    };
    await saveAuthSession(nextSession);
    setSession(nextSession);
  }, []);

  const logout = useCallback(async () => {
    if (supabase && isSupabaseConfigured) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Ignore signOut network errors when offline
      }
    }
    await saveAuthSession(null);
    setSession(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        isAuthLoading,
        isSupabaseEnabled: isSupabaseConfigured,
        loginCollectorWithSupabase,
        loginCollectorLocalMode,
        loginFarmerByContact,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
