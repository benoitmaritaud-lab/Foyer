import { useState, type FormEvent } from 'react';
import { Chips, Field } from '../components/ui';
import { deleteContractFiles } from '../lib/contracts';
import { EXPENSE_CATEGORIES, FREQUENCIES, euros, monthly, tipsFor, type Expense, type ExpenseCategory, type Frequency } from '../lib/expenses';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';
import ContractFiles from './ContractFiles';

const today = () => new Date().toISOString().slice(0, 10);

export default function ExpenseEditor({
  expense: initial,
  all,
  onClose,
}: {
  expense: Expense | null;
  all: Expense[];
  onClose: (changed: boolean) => void;
}) {
  const { household, userId, members } = useSession();
  // Joindre un contrat à une nouvelle dépense l'enregistre : elle devient alors une dépense existante.
  const [expense, setExpense] = useState(initial);
  const [changed, setChanged] = useState(false);
  const [name, setName] = useState(expense?.name ?? '');
  const [provider, setProvider] = useState(expense?.provider ?? '');
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? 'telecom');
  const [amount, setAmount] = useState(expense ? String(expense.amount).replace('.', ',') : '');
  const [frequency, setFrequency] = useState<Frequency>(expense?.frequency ?? 'mensuel');
  const [paidBy, setPaidBy] = useState<string | null>(expense ? expense.paid_by : null);
  const [contractEnd, setContractEnd] = useState(expense?.contract_end ?? '');
  const [notes, setNotes] = useState(expense?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const value = Number(amount.replace(',', '.').replace(/\s/g, ''));
  const draft: Expense = {
    id: expense?.id ?? 'draft',
    household_id: household!.id,
    name,
    provider: provider || null,
    category,
    amount: Number.isFinite(value) ? value : 0,
    frequency,
    paid_by: paidBy,
    contract_end: contractEnd || null,
    notes: notes || null,
    reviewed_at: expense?.reviewed_at ?? null,
    created_at: expense?.created_at ?? '',
  };
  const tips = name.trim() ? tipsFor(draft, all) : [];

  async function persist(extra: Partial<Expense> = {}): Promise<Expense | null> {
    if (!Number.isFinite(value) || value < 0) {
      setMsg('Montant invalide.');
      return null;
    }
    setBusy(true);
    const payload = {
      household_id: household!.id,
      name: name.trim(),
      provider: provider.trim() || null,
      category,
      amount: value,
      frequency,
      paid_by: paidBy,
      contract_end: contractEnd || null,
      notes: notes.trim() || null,
      ...extra,
    };
    const { data, error } = expense
      ? await supabase.from('expenses').update(payload).eq('id', expense.id).select().single()
      : await supabase.from('expenses').insert(payload).select().single();
    setBusy(false);
    if (error) {
      setMsg(/fetch/i.test(error.message) ? 'Pas de connexion internet.' : error.message);
      return null;
    }
    return data as Expense;
  }

  async function ensureExpense() {
    if (expense) return expense.id;
    const created = await persist();
    if (!created) return null;
    setExpense(created);
    setChanged(true);
    return created.id;
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (await persist()) onClose(true);
  }

  async function markReviewed() {
    if (await persist({ reviewed_at: today() })) onClose(true);
  }

  async function remindEnd() {
    if (!contractEnd) return;
    const due = new Date(contractEnd + 'T09:00:00');
    const { error } = await supabase.from('tasks').insert({
      household_id: household!.id,
      title: `Fin d'engagement : ${name.trim()}${provider ? ` (${provider.trim()})` : ''}`,
      notes: 'Comparer les offres et renégocier avant la fin de l’engagement.',
      category: 'admin',
      assigned_to: null,
      due_at: due.toISOString(),
      remind_days_before: 30,
    });
    setMsg(error ? error.message : 'Tâche créée dans l’onglet Tâches, avec un rappel 1 mois avant ✅');
  }

  async function remove() {
    if (!expense || !confirm(`Supprimer « ${expense.name} » ?`)) return;
    setBusy(true);
    const fileError = await deleteContractFiles(expense.id);
    if (fileError) {
      setBusy(false);
      setMsg(`Suppression impossible : ${fileError}`);
      return;
    }
    await supabase.from('expenses').delete().eq('id', expense.id);
    onClose(true);
  }

  return (
    <div className="sheet-backdrop" onClick={() => onClose(changed)}>
      <form className="sheet" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <div className="sheet-head">
          <button type="button" className="link" onClick={() => onClose(changed)}>
            {changed ? 'Fermer' : 'Annuler'}
          </button>
          <strong>{expense ? 'Dépense' : 'Nouvelle dépense'}</strong>
          <button className="link bold" disabled={busy || !name.trim() || !amount}>
            {expense ? 'Enregistrer' : 'Ajouter'}
          </button>
        </div>
        <div className="sheet-body stack">
          <Field label="Catégorie">
            <Chips
              options={EXPENSE_CATEGORIES.map((c) => ({ value: c.value, label: `${c.emoji} ${c.label}` }))}
              value={category}
              onChange={setCategory}
            />
          </Field>
          <Field label="Nom">
            <input className="input" required placeholder="Ex. Forfait mobile Benoit" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Fournisseur">
            <input className="input" placeholder="Ex. Free, EDF, MAIF…" value={provider} onChange={(e) => setProvider(e.target.value)} />
          </Field>
          <div className="two-cols">
            <Field label="Montant (€)">
              <input
                className="input"
                inputMode="decimal"
                required
                placeholder="19,99"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            <Field label="Fin d'engagement">
              <input className="input" type="date" value={contractEnd} onChange={(e) => setContractEnd(e.target.value)} />
            </Field>
          </div>
          <Chips options={FREQUENCIES} value={frequency} onChange={setFrequency} />
          {frequency !== 'mensuel' && Number.isFinite(value) && value > 0 ? (
            <p className="hint">Soit {euros(monthly(draft), 2)} par mois.</p>
          ) : null}
          <Field label="Payé par">
            <Chips
              options={[
                { value: null as string | null, label: 'Compte commun' },
                ...members.map((m) => ({ value: m.user_id as string | null, label: m.user_id === userId ? 'Moi' : m.display_name })),
              ]}
              value={paidBy}
              onChange={setPaidBy}
            />
          </Field>
          <Field label="Notes">
            <textarea className="input" rows={2} placeholder="Options, n° client…" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>

          <ContractFiles
            householdId={household!.id}
            expenseId={expense?.id ?? null}
            canAttach={!busy && !!name.trim() && !!amount.trim()}
            ensureExpense={ensureExpense}
            onChanged={() => setChanged(true)}
          />

          {tips.length ? (
            <div className="tips">
              <div className="label">💡 Pistes d'économies</div>
              {tips.map((t, i) => (
                <div key={i} className={`tip ${t.level}`}>
                  {t.text}
                  {t.link ? (
                    <>
                      {' '}
                      <a href={t.link.url} target="_blank" rel="noreferrer">
                        {t.link.label} ↗
                      </a>
                    </>
                  ) : null}
                </div>
              ))}
              {expense ? (
                <button type="button" className="btn secondary small" onClick={markReviewed} disabled={busy}>
                  ✓ J'ai fait le point aujourd'hui
                </button>
              ) : null}
              {expense?.reviewed_at ? (
                <p className="hint">Dernier point : {new Date(expense.reviewed_at).toLocaleDateString('fr-FR')}</p>
              ) : null}
            </div>
          ) : null}

          {contractEnd && expense ? (
            <button type="button" className="btn secondary" onClick={remindEnd}>
              🔔 Créer une tâche de rappel avant la fin d'engagement
            </button>
          ) : null}
          {msg ? <p className="notice">{msg}</p> : null}
          {expense ? (
            <button type="button" className="btn danger" onClick={remove} disabled={busy}>
              Supprimer la dépense
            </button>
          ) : null}
        </div>
      </form>
    </div>
  );
}
