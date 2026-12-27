import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { ACCEPT, deleteContract, isMissingTable, listContracts, uploadContract, type Contract } from '../lib/contracts';

/** Contrats joints à une dépense. `ensureExpense` enregistre d'abord une dépense encore non créée. */
export default function ContractFiles({
  householdId,
  expenseId,
  canAttach,
  ensureExpense,
  onChanged,
}: {
  householdId: string;
  expenseId: string | null;
  canAttach: boolean;
  ensureExpense: () => Promise<string | null>;
  onChanged: () => void;
}) {
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [notReady, setNotReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (id: string) => {
    const res = await listContracts(id);
    if (res.error) {
      if (isMissingTable(res.error)) setNotReady(true);
      else setError('Impossible de charger les contrats. Vérifiez la connexion.');
      return;
    }
    setContracts(res.contracts);
    setUrls(res.urls);
  }, []);

  useEffect(() => {
    if (expenseId) load(expenseId);
  }, [expenseId, load]);

  async function attach(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = ''; // permet de rechoisir le même fichier
    if (!files.length) return;
    setBusy(true);
    setError(null);
    const id = await ensureExpense();
    if (id) {
      const errors: string[] = [];
      for (const f of files) {
        const err = await uploadContract(f, householdId, id);
        if (err) errors.push(err);
      }
      await load(id);
      if (errors.length) setError(errors.join(' '));
      onChanged();
    }
    setBusy(false);
  }

  async function remove(c: Contract) {
    if (!confirm(`Supprimer le contrat « ${c.file_name} » ?`)) return;
    setBusy(true);
    setError(await deleteContract(c));
    await load(c.expense_id);
    setBusy(false);
    onChanged();
  }

  return (
    <div className="field">
      <span className="label">Contrats</span>
      {notReady ? (
        <p className="hint">L'ajout de contrats sera disponible après la mise à jour de la base (supabase/contrats.sql).</p>
      ) : (
        <>
          {contracts.map((c) => (
            <div key={c.id} className="contract">
              <a className="grow" href={urls[c.path]} target="_blank" rel="noreferrer">
                📎 {c.file_name}
              </a>
              <button type="button" className="icon-btn" aria-label={`Supprimer ${c.file_name}`} disabled={busy} onClick={() => remove(c)}>
                ✕
              </button>
            </div>
          ))}
          <label className={`btn secondary small file-btn${busy || !canAttach ? ' disabled' : ''}`}>
            {busy ? 'Un instant…' : '📎 Joindre un contrat (PDF ou photos)'}
            <input type="file" accept={ACCEPT} multiple disabled={busy || !canAttach} onChange={attach} />
          </label>
          {!canAttach ? <p className="hint">Indiquez d'abord le nom et le montant.</p> : null}
        </>
      )}
      {error ? <p className="notice">{error}</p> : null}
    </div>
  );
}
