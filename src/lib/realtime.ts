import { useEffect, useRef } from 'react';
import { supabase } from './supabase';

/** Recharge quand une table du foyer change (et au retour sur l'appli). */
export function useLiveRefetch(table: string, householdId: string | undefined, onChange: () => void) {
  const cb = useRef(onChange);
  cb.current = onChange;

  useEffect(() => {
    if (!householdId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const trigger = () => {
      clearTimeout(timer);
      timer = setTimeout(() => cb.current(), 150);
    };
    const channel = supabase
      .channel(`${table}:${householdId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table }, trigger)
      .subscribe();
    const onVisible = () => document.visibilityState === 'visible' && trigger();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', trigger);
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', trigger);
    };
  }, [table, householdId]);
}
