import { readCache, writeCache } from './cache';
import { supabase } from './supabase';
import type { ShoppingItem } from './types';

/**
 * Liste de courses utilisable hors réseau (magasin mal couvert) :
 * chaque action est appliquée tout de suite à l'écran, mémorisée dans une
 * « boîte d'envoi » locale, puis envoyée à Supabase dès que le réseau revient.
 */
export type Op =
  | { kind: 'insert'; item: ShoppingItem }
  | { kind: 'update'; id: string; checked: boolean; checked_at: string | null }
  | { kind: 'delete'; id: string }
  | { kind: 'clear'; household_id: string; ids: string[] };

const itemsKey = (h: string) => `foyer:courses:${h}`;
const outboxKey = (h: string) => `foyer:outbox:${h}`;

export const cachedItems = (h: string) => readCache<ShoppingItem[]>(itemsKey(h), []);
export const saveItems = (h: string, items: ShoppingItem[]) => writeCache(itemsKey(h), items);
export const pendingOps = (h: string) => readCache<Op[]>(outboxKey(h), []);

export function applyOp(items: ShoppingItem[], op: Op): ShoppingItem[] {
  switch (op.kind) {
    case 'insert':
      return items.some((i) => i.id === op.item.id) ? items : [...items, op.item];
    case 'update':
      return items.map((i) => (i.id === op.id ? { ...i, checked: op.checked, checked_at: op.checked_at } : i));
    case 'delete':
      return items.filter((i) => i.id !== op.id);
    case 'clear':
      return items.filter((i) => !op.ids.includes(i.id));
  }
}

export function enqueue(h: string, op: Op) {
  writeCache(outboxKey(h), [...pendingOps(h), op]);
}

async function send(op: Op) {
  switch (op.kind) {
    case 'insert': {
      const { id, household_id, name, quantity, checked, checked_at, created_at } = op.item;
      return supabase
        .from('shopping_items')
        .upsert({ id, household_id, name, quantity, checked, checked_at, created_at }, { onConflict: 'id', ignoreDuplicates: true });
    }
    case 'update':
      return supabase.from('shopping_items').update({ checked: op.checked, checked_at: op.checked_at }).eq('id', op.id);
    case 'delete':
      return supabase.from('shopping_items').delete().eq('id', op.id);
    case 'clear':
      return supabase.from('shopping_items').delete().in('id', op.ids);
  }
}

let flushing = false;

/** Envoie la boîte d'envoi dans l'ordre. Renvoie true si tout est parti. */
export async function flush(h: string): Promise<boolean> {
  if (flushing) return false;
  flushing = true;
  try {
    let ops = pendingOps(h);
    while (ops.length) {
      const { error } = await send(ops[0]);
      if (error) {
        const network = !navigator.onLine || /fetch|network|load failed/i.test(error.message);
        if (network) return false; // on réessaiera au retour du réseau
        console.warn('Opération abandonnée', ops[0], error.message);
      }
      ops = pendingOps(h).slice(1);
      writeCache(outboxKey(h), ops);
    }
    return true;
  } catch {
    return false; // erreur réseau levée
  } finally {
    flushing = false;
  }
}
