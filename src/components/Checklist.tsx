import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Check } from './ui';
import { useLiveRefetch } from '../lib/realtime';
import { useSession } from '../lib/session';
import { applyOp, isMissingTable, type ChecklistStore, type Op } from '../lib/checklist';
import { supabase } from '../lib/supabase';
import type { ChecklistItem } from '../lib/types';

type Props = {
  store: ChecklistStore;
  title: string;
  placeholder: string;
  todoLabel: string;
  doneLabel: string;
  empty: string;
  /** Affiché quand la liste contient des éléments et qu'ils sont tous cochés. */
  allDone?: string;
  /** Bouton en face des éléments cochés, pour tous les décocher d'un coup. */
  uncheckAll?: { label: string; confirm: string };
  /**
   * Les éléments cochés forment une réserve en deux catégories, par ordre alphabétique : un appui les remet dans la liste.
   * ↓ descend un élément dans la seconde catégorie (titre donné ici), où ↑ le remonte et ✕ le supprime.
   */
  occasionalLabel?: string;
};

/** Liste partagée à cocher, commune aux onglets Courses et Valise. */
export default function Checklist({ store, title, placeholder, todoLabel, doneLabel, empty, allDone, uncheckAll, occasionalLabel }: Props) {
  const { cachedItems, enqueue, flush, pendingOps, saveItems } = store;
  const { household, userId, memberName } = useSession();
  const hid = household!.id;
  const [items, setItems] = useState<ChecklistItem[]>(() => cachedItems(hid));
  const [pending, setPending] = useState(() => pendingOps(hid).length);
  const [missing, setMissing] = useState(false);
  const [name, setName] = useState('');
  const [qty, setQty] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    await flush(hid);
    const ops = pendingOps(hid);
    setPending(ops.length);
    const { data, error } = await supabase.from(store.table).select('*').eq('household_id', hid).order('created_at');
    setMissing(!!error && isMissingTable(error));
    if (error || !data) return; // hors ligne : on garde l'affichage local
    // On réapplique les actions pas encore envoyées par-dessus la version serveur.
    const merged = ops.reduce(applyOp, data as ChecklistItem[]);
    setItems(merged);
    saveItems(hid, merged);
  }, [hid, store, flush, pendingOps, saveItems]);

  useEffect(() => {
    load();
  }, [load]);
  useLiveRefetch(store.table, hid, load);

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
      // Sans quantité saisie, on garde celle de la dernière fois.
      if (existing.checked) act({ kind: 'update', id: existing.id, checked: false, checked_at: null, ...(q ? { quantity: q } : {}) });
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

  const toggle = (i: ChecklistItem) =>
    act({ kind: 'update', id: i.id, checked: !i.checked, checked_at: i.checked ? null : new Date().toISOString() });

  const reusable = !!occasionalLabel;
  const { todo, done } = useMemo(
    () => ({
      todo: items.filter((i) => !i.checked),
      done: items
        .filter((i) => i.checked)
        .sort((a, b) =>
          reusable ? a.name.localeCompare(b.name, 'fr') : (b.checked_at ?? '').localeCompare(a.checked_at ?? ''),
        ),
    }),
    [items, reusable],
  );

  const deleteButton = (i: ChecklistItem) => (
    <button
      className="icon-btn"
      aria-label={`Supprimer ${i.name}`}
      onClick={(e) => {
        e.stopPropagation();
        act({ kind: 'delete', id: i.id });
      }}
    >
      ✕
    </button>
  );

  const moveButton = (i: ChecklistItem) => (
    <button
      className="icon-btn move"
      aria-label={i.occasional ? `Remonter ${i.name} dans ${doneLabel}` : `Descendre ${i.name} dans ${occasionalLabel}`}
      onClick={(e) => {
        e.stopPropagation();
        act({ kind: 'move', id: i.id, occasional: !i.occasional });
      }}
    >
      {i.occasional ? '↑' : '↓'}
    </button>
  );

  const reserve = (label: string, list: ChecklistItem[]) =>
    list.length > 0 ? (
      <>
        <div className="section-head">
          <span>{label} ({list.length})</span>
        </div>
        {list.map((i) => (
          <div key={i.id} className="row" onClick={() => toggle(i)}>
            <span className="readd" role="button" aria-label={`Remettre ${i.name} dans la liste`}>+</span>
            <div className="grow name">
              {i.name}
              {i.quantity ? <span className="qty-label"> × {i.quantity}</span> : null}
            </div>
            {moveButton(i)}
            {i.occasional ? deleteButton(i) : null}
          </div>
        ))}
      </>
    ) : null;

  return (
    <div className="page">
      <h1 className="h1">{title}</h1>
      <form className="add-row" onSubmit={add}>
        <input
          ref={inputRef}
          className="input grow"
          placeholder={placeholder}
          value={name}
          onChange={(e) => setName(e.target.value)}
          enterKeyHint="done"
        />
        <input className="input qty" placeholder="Qté" value={qty} onChange={(e) => setQty(e.target.value)} />
        <button className="add-btn" aria-label="Ajouter">
          +
        </button>
      </form>
      {missing ? (
        <p className="notice">Cette liste n'est pas encore activée dans la base de données. Vos ajouts restent sur ce téléphone en attendant.</p>
      ) : pending > 0 ? <p className="offline">Hors ligne · {pending} modification(s) seront envoyées au retour du réseau</p> : null}

      <div className="section-head">
        <span>{todoLabel} ({todo.length})</span>
      </div>
      {todo.length === 0 ? <p className="empty">{allDone && done.length ? allDone : empty}</p> : null}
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
          {deleteButton(i)}
        </div>
      ))}

      {occasionalLabel ? (
        <>
          {reserve(doneLabel, done.filter((i) => !i.occasional))}
          {reserve(occasionalLabel, done.filter((i) => i.occasional))}
        </>
      ) : done.length > 0 ? (
        <>
          <div className="section-head">
            <span>{doneLabel} ({done.length})</span>
            {uncheckAll ? (
              <button
                className="link"
                onClick={() => confirm(uncheckAll.confirm) && act({ kind: 'uncheck', ids: done.map((d) => d.id) })}
              >
                {uncheckAll.label}
              </button>
            ) : null}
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
