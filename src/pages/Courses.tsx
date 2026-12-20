import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Check } from '../components/ui';
import { useLiveRefetch } from '../lib/realtime';
import { useSession } from '../lib/session';
import { applyOp, cachedItems, enqueue, flush, pendingOps, saveItems, type Op } from '../lib/shopping';
import { supabase } from '../lib/supabase';
import type { ShoppingItem } from '../lib/types';

export default function Courses() {
  const { household, userId, memberName } = useSession();
  const hid = household!.id;
  const [items, setItems] = useState<ShoppingItem[]>(() => cachedItems(hid));
  const [pending, setPending] = useState(() => pendingOps(hid).length);
  const [name, setName] = useState('');
  const [qty, setQty] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    await flush(hid);
    const ops = pendingOps(hid);
    setPending(ops.length);
    const { data, error } = await supabase.from('shopping_items').select('*').eq('household_id', hid).order('created_at');
    if (error || !data) return; // hors ligne : on garde l'affichage local
    // On réapplique les actions pas encore envoyées par-dessus la version serveur.
    const merged = ops.reduce(applyOp, data as ShoppingItem[]);
    setItems(merged);
    saveItems(hid, merged);
  }, [hid]);

  useEffect(() => {
    load();
  }, [load]);
  useLiveRefetch('shopping_items', hid, load);

  function act(op: Op) {
    setItems((prev) => {
      const next = applyOp(prev, op);
      saveItems(hid, next);
      return next;
    });
    enqueue(hid, op);
    setPending(pendingOps(hid).length);
    flush(hid).then(() => setPending(pendingOps(hid).length));
  }

  function add(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    const q = qty.trim() || null;
    setName('');
    setQty('');
    inputRef.current?.focus();
    const existing = items.find((i) => i.name.toLowerCase() === n.toLowerCase());
    if (existing) {
      if (existing.checked) act({ kind: 'update', id: existing.id, checked: false, checked_at: null });
      return;
    }
    act({
      kind: 'insert',
      item: {
        id: crypto.randomUUID(),
        household_id: hid,
        name: n,
        quantity: q,
        checked: false,
        created_by: userId,
        created_at: new Date().toISOString(),
        checked_at: null,
      },
    });
  }

  const toggle = (i: ShoppingItem) =>
    act({ kind: 'update', id: i.id, checked: !i.checked, checked_at: i.checked ? null : new Date().toISOString() });

  const { todo, done } = useMemo(
    () => ({
      todo: items.filter((i) => !i.checked),
      done: items.filter((i) => i.checked).sort((a, b) => (b.checked_at ?? '').localeCompare(a.checked_at ?? '')),
    }),
    [items],
  );

  return (
    <div className="page">
      <h1 className="h1">Courses</h1>
      <form className="add-row" onSubmit={add}>
        <input
          ref={inputRef}
          className="input grow"
          placeholder="Ajouter un article…"
          value={name}
          onChange={(e) => setName(e.target.value)}
          enterKeyHint="done"
        />
        <input className="input qty" placeholder="Qté" value={qty} onChange={(e) => setQty(e.target.value)} />
        <button className="add-btn" aria-label="Ajouter">
          +
        </button>
      </form>
      {pending > 0 ? <p className="offline">Hors ligne · {pending} modification(s) seront envoyées au retour du réseau</p> : null}

      <div className="section-head">
        <span>À acheter ({todo.length})</span>
      </div>
      {todo.length === 0 ? <p className="empty">La liste est vide. Ajoutez un article dès que vous y pensez 🛒</p> : null}
      {todo.map((i) => (
        <div key={i.id} className="row" onClick={() => toggle(i)}>
          <Check checked={false} />
          <div className="grow">
            <div className="name">
              {i.name}
              {i.quantity ? <span className="qty-label"> × {i.quantity}</span> : null}
            </div>
            {i.created_by && i.created_by !== userId ? <div className="meta">ajouté par {memberName(i.created_by)}</div> : null}
          </div>
          <button
            className="icon-btn"
            aria-label="Supprimer"
            onClick={(e) => {
              e.stopPropagation();
              act({ kind: 'delete', id: i.id });
            }}
          >
            ✕
          </button>
        </div>
      ))}

      {done.length > 0 ? (
        <>
          <div className="section-head">
            <span>Dans le caddie ({done.length})</span>
            <button
              className="link"
              onClick={() =>
                confirm('Courses terminées ? Les articles cochés seront retirés de la liste.') &&
                act({ kind: 'clear', household_id: hid, ids: done.map((d) => d.id) })
              }
            >
              Vider
            </button>
          </div>
          {done.map((i) => (
            <div key={i.id} className="row done" onClick={() => toggle(i)}>
              <Check checked />
              <div className="grow name">
                {i.name}
                {i.quantity ? <span className="qty-label"> × {i.quantity}</span> : null}
              </div>
            </div>
          ))}
        </>
      ) : null}
    </div>
  );
}
