import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';
import { readCache, writeCache } from './cache';
import type { Household, Member } from './types';

type Ctx = {
  loading: boolean;
  session: Session | null;
  userId: string | null;
  household: Household | null;
  members: Member[];
  memberName: (userId: string | null | undefined) => string;
  refreshHousehold: () => Promise<void>;
};

const SessionContext = createContext<Ctx | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [household, setHousehold] = useState<Household | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [authReady, setAuthReady] = useState(false);
  const [householdReady, setHouseholdReady] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id ?? null;

  const refreshHousehold = useCallback(async () => {
    if (!userId) {
      setHousehold(null);
      setMembers([]);
      setHouseholdReady(true);
      return;
    }
    const cacheKey = `foyer:household:${userId}`;
    const { data: me, error } = await supabase
      .from('household_members')
      .select('household_id, households(id, name, invite_code)')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) {
      // Hors ligne : on reprend le dernier foyer connu.
      const cached = readCache<{ h: Household | null; m: Member[] }>(cacheKey, { h: null, m: [] });
      setHousehold(cached.h);
      setMembers(cached.m);
      setHouseholdReady(true);
      return;
    }
    const h = (me?.households ?? null) as unknown as Household | null;
    let list: Member[] = [];
    if (h) {
      const { data: all } = await supabase
        .from('household_members')
        .select('household_id, user_id, display_name')
        .eq('household_id', h.id)
        .order('joined_at');
      list = (all ?? []) as Member[];
    }
    setHousehold(h);
    setMembers(list);
    writeCache(cacheKey, { h, m: list });
    setHouseholdReady(true);
  }, [userId]);

  useEffect(() => {
    setHouseholdReady(false);
    refreshHousehold();
  }, [refreshHousehold]);

  // Quand le conjoint rejoint le foyer, sa présence apparaît sans relancer l'appli.
  useEffect(() => {
    if (!household?.id) return;
    const ch = supabase
      .channel(`members:${household.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'household_members' }, () => refreshHousehold())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [household?.id, refreshHousehold]);

  const memberName = useCallback(
    (id: string | null | undefined) => {
      if (!id) return 'Nous deux';
      if (id === userId) return 'Moi';
      return members.find((m) => m.user_id === id)?.display_name ?? '—';
    },
    [members, userId],
  );

  return (
    <SessionContext.Provider
      value={{
        loading: !authReady || !householdReady,
        session,
        userId,
        household,
        members,
        memberName,
        refreshHousehold,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession doit être utilisé dans <SessionProvider>');
  return ctx;
}
