import { readCache, writeCache } from './cache';
import { supabase } from './supabase';
import type { ChecklistItem } from './types';

/**
 * Listes à cocher utilisables hors réseau (courses, valise) :
 * chaque action est appliquée tout de suite à l'écran, mémorisée dans une
 * « boîte d'envoi » locale, puis envoyée à Supabase dès que le réseau revient.
 */
export type Op =
  | { kind: 'insert'; item: ChecklistItem }
  | { kind: 'update'; id: string; checked: boolean; checked_at: string | null; quantity?: string }
  | { kind: 'delete'; id: string }
  | { kind: 'move'; id: string; occasional: boolean }
  // N'est plus émise, mais peut encore attendre dans la boîte d'envoi d'un téléphone resté hors ligne.
  | { kind: 'clear'; household_id: string; ids: string[] }
  | { kind: 'uncheck'; ids: string[] };

/** La table n'existe pas encore : le script SQL de la mise à jour n'a pas été exécuté. */
export const isMissingTable = (error: { code?: string }) => error.code === 'PGRST205' || error.code === '42P01';

export function applyOp(items: ChecklistItem[], op: Op): ChecklistItem[] {
  switch (op.kind) {
    case 'insert':
      return items.some((i) => i.id === op.item.id) ? items : [...items, op.item];
    case 'update':
      return items.map((i) =>
        i.id === op.id ? { ...i, checked: op.checked, checked_at: op.checked_at, quantity: op.quantity ?? i.quantity } : i,
      );
    case 'move':
      return items.map((i) => (i.id === op.id ? { ...i, occasional: op.occasional } : i));
    case 'delete':
      return items.filter((i) => i.id !== op.id);
    case 'clear':
      return items.filter((i) => !op.ids.includes(i.id));
    case 'uncheck':
      return items.map((i) => (op.ids.includes(i.id) ? { ...i, checked: false, checked_at: null } : i));
  }
}

export type ChecklistStore = ReturnType<typeof createStore>;

function createStore(table: string, itemsPrefix: string, outboxPrefix: string) {
  const itemsKey = (h: string) => `${itemsPrefix}:${h}`;
  const outboxKey = (h: string) => `${outboxPrefix}:${h}`;
  const pendingOps = (h: string) => readCache<Op[]>(outboxKey(h), []);
  let flushing = false;

  async function send(op: Op) {
    switch (op.kind) {
      case 'insert': {
        const { id, household_id, name, quantity, checked, checked_at, created_at } = op.item;
        return supabase
          .from(table)
          .upsert({ id, household_id, name, quantity, checked, checked_at, created_at }, { onConflict: 'id', ignoreDuplicates: true });
      }
      case 'update':
        return supabase
          .from(table)
          .update({ checked: op.checked, checked_at: op.checked_at, ...(op.quantity ? { quantity: op.quantity } : {}) })
          .eq('id', op.id);
      case 'move':
        return supabase.from(table).update({ occasional: op.occasional }).eq('id', op.id);
      case 'delete':
        return supabase.from(table).delete().eq('id', op.id);
      case 'clear':
        return supabase.from(table).delete().in('id', op.ids);
      case 'uncheck':
        return supabase.from(table).update({ checked: false, checked_at: null }).in('id', op.ids);
    }
  }

  return {
    table,
    cachedItems: (h: string) => readCache<ChecklistItem[]>(itemsKey(h), []),
    saveItems: (h: string, items: ChecklistItem[]) => writeCache(itemsKey(h), items),
    pendingOps,
    enqueue: (h: string, op: Op) => writeCache(outboxKey(h), [...pendingOps(h), op]),

    /** Envoie la boîte d'envoi dans l'ordre. Renvoie true si tout est parti. */
    async flush(h: string): Promise<boolean> {
      if (flushing) return false;
      flushing = true;
      try {
        let ops = pendingOps(h);
        while (ops.length) {
          const { error } = await send(ops[0]);
          if (error) {
            const network = !navigator.onLine || /fetch|network|load failed/i.test(error.message);
            if (network || isMissingTable(error)) return false; // on garde tout et on réessaiera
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
    },
  };
}

// Les clés des courses ne changent pas : les téléphones déjà installés gardent leur liste.
export const shoppingStore = createStore('shopping_items', 'foyer:courses', 'foyer:outbox');
export const packingStore = createStore('packing_items', 'foyer:valise', 'foyer:outbox-valise');
