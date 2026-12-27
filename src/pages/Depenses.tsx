import { useCallback, useEffect, useMemo, useState } from 'react';
import { readCache, writeCache } from '../lib/cache';
import { EXPENSE_CATEGORIES, euros, monthly, tipsFor, type Expense } from '../lib/expenses';
import { useLiveRefetch } from '../lib/realtime';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';
import ExpenseEditor from './ExpenseEditor';

export default function Depenses() {
  const { household, members, userId, memberName } = useSession();
  const hid = household!.id;
  const cacheKey = `foyer:depenses:${hid}`;
  const [items, setItems] = useState<Expense[]>(() => readCache(cacheKey, []));
  const [withContract, setWithContract] = useState<Set<string>>(() => new Set());
  const [editing, setEditing] = useState<Expense | 'new' | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('expenses').select('*').eq('household_id', hid).order('name');
    if (data) {
      setItems(data as Expense[]);
      writeCache(cacheKey, data);
    }
    const { data: contracts } = await supabase.from('contracts').select('expense_id').eq('household_id', hid);
    if (contracts) setWithContract(new Set(contracts.map((c) => c.expense_id as string)));
  }, [hid, cacheKey]);

  useEffect(() => {
    load();
  }, [load]);
  useLiveRefetch('expenses', hid, load);

  const totalMonth = items.reduce((s, e) => s + monthly(e), 0);
  const payers = [
    { key: 'commun', label: '🏦 Compte commun', total: items.filter((e) => !e.paid_by).reduce((s, e) => s + monthly(e), 0) },
    ...members.map((m) => ({
      key: m.user_id,
      label: `👤 ${m.user_id === userId ? `${m.display_name} (moi)` : m.display_name}`,
      total: items.filter((e) => e.paid_by === m.user_id).reduce((s, e) => s + monthly(e), 0),
    })),
  ];
  const byCat = useMemo(
    () =>
      EXPENSE_CATEGORIES.map((c) => {
        const list = items.filter((e) => e.category === c.value).sort((a, b) => monthly(b) - monthly(a));
        return { ...c, list, total: list.reduce((s, e) => s + monthly(e), 0) };
      })
        .filter((c) => c.list.length)
        .sort((a, b) => b.total - a.total),
    [items],
  );
  const actions = items.filter((e) => tipsFor(e, items).some((t) => t.level === 'action')).length;

  return (
    <div className="page">
      <h1 className="h1">Dépenses</h1>
      <div className="card summary">
        <div>
          <div className="big">{euros(totalMonth)}</div>
          <div className="muted">par mois</div>
        </div>
        <div className="right">
          <div className="mid">{euros(totalMonth * 12)}</div>
          <div className="muted">par an</div>
        </div>
      </div>
      <div className="card payers">
        {payers.map((p) => (
          <div key={p.key} className="payer-row">
            <span>{p.label}</span>
            <span className="payer-amount">
              {euros(p.total)}
              <span className="muted"> /mois</span>
            </span>
          </div>
        ))}
      </div>
      {byCat.length ? (
        <div className="bars">
          {byCat.map((c) => (
            <div key={c.value} className="bar-row">
              <span className="bar-label">
                {c.emoji} {c.label}
              </span>
              <span className="bar">
                <span style={{ width: `${(c.total / totalMonth) * 100}%` }} />
              </span>
              <span className="bar-value">{euros(c.total)}</span>
            </div>
          ))}
        </div>
      ) : null}
      {actions > 0 ? <p className="tip-banner">💡 {actions} dépense(s) à revoir pour économiser : touchez celles marquées 💡, puis « J'ai fait le point ».</p> : null}

      {items.length === 0 ? (
        <p className="empty">
          Ajoutez vos dépenses récurrentes (loyer, électricité, box, mobiles, assurances, abonnements…) pour voir le total et des
          pistes d'économies.
        </p>
      ) : null}

      {byCat.map((c) => (
        <div key={c.value}>
          <div className="section-head">
            <span>
              {c.emoji} {c.label}
            </span>
            <span>{euros(c.total)}/mois</span>
          </div>
          {c.list.map((e) => {
            const hasAction = tipsFor(e, items).some((t) => t.level === 'action');
            return (
              <div key={e.id} className="row" onClick={() => setEditing(e)}>
                <div className="grow">
                  <div className="name">
                    {e.name} {hasAction ? '💡' : ''} {withContract.has(e.id) ? '📎' : ''}
                  </div>
                  <div className="meta">
                    {[e.provider, e.paid_by ? `payé par ${memberName(e.paid_by)}` : 'compte commun'].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <div className="amount">
                  {euros(Number(e.amount), 2)}
                  <div className="meta">{e.frequency}</div>
                </div>
              </div>
            );
          })}
        </div>
      ))}

      <button className="fab" onClick={() => setEditing('new')}>
        ＋ Nouvelle dépense
      </button>
      {editing ? (
        <ExpenseEditor
          expense={editing === 'new' ? null : editing}
          all={items}
          onClose={(changed) => {
            setEditing(null);
            if (changed) load();
          }}
        />
      ) : null}
    </div>
  );
}
