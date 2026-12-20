import { useState, type FormEvent } from 'react';
import { Chips, Field } from '../components/ui';
import { reminderDate } from '../lib/push';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';
import { CATEGORIES, REMINDER_OPTIONS, type Task, type TaskCategory } from '../lib/types';

/** Date ↔ valeur d'un <input type="datetime-local"> (heure locale). */
const toLocalInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

function defaultDue() {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  d.setHours(9, 0, 0, 0);
  return toLocalInput(d);
}

export default function TaskEditor({ task, onClose }: { task: Task | null; onClose: (changed: boolean) => void }) {
  const { household, userId, members } = useSession();
  const [title, setTitle] = useState(task?.title ?? '');
  const [notes, setNotes] = useState(task?.notes ?? '');
  const [category, setCategory] = useState<TaskCategory>(task?.category ?? 'admin');
  const [assignedTo, setAssignedTo] = useState<string | null>(task ? task.assigned_to : null);
  const [hasDue, setHasDue] = useState(task ? !!task.due_at : true);
  const [due, setDue] = useState(task?.due_at ? toLocalInput(new Date(task.due_at)) : defaultDue());
  const [remind, setRemind] = useState<number | null>(task ? task.remind_days_before : 1);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const dueIso = hasDue && due ? new Date(due).toISOString() : null;
  const rd = reminderDate(dueIso, hasDue ? remind : null);
  const who =
    assignedTo === null ? 'chacun' : assignedTo === userId ? 'vous' : members.find((m) => m.user_id === assignedTo)?.display_name;

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const payload = {
      household_id: household!.id,
      title: title.trim(),
      notes: notes.trim() || null,
      category,
      assigned_to: assignedTo,
      due_at: dueIso,
      remind_days_before: hasDue ? remind : null,
    };
    const { error } = task
      ? await supabase.from('tasks').update(payload).eq('id', task.id)
      : await supabase.from('tasks').insert(payload);
    setBusy(false);
    if (error) return setMsg(/fetch/i.test(error.message) ? 'Pas de connexion internet.' : error.message);
    onClose(true);
  }

  async function remove() {
    if (!task || !confirm(`Supprimer « ${task.title} » ?`)) return;
    await supabase.from('tasks').delete().eq('id', task.id);
    onClose(true);
  }

  return (
    <div className="sheet-backdrop" onClick={() => onClose(false)}>
      <form className="sheet" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <div className="sheet-head">
          <button type="button" className="link" onClick={() => onClose(false)}>
            Annuler
          </button>
          <strong>{task ? 'Modifier' : 'Nouvelle tâche'}</strong>
          <button className="link bold" disabled={busy || !title.trim()}>
            {task ? 'Enregistrer' : 'Ajouter'}
          </button>
        </div>
        <div className="sheet-body stack">
          <Field label="Titre">
            <input
              className="input"
              autoFocus={!task}
              required
              placeholder="Ex. Déclaration d'impôts"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
          <Field label="Catégorie">
            <Chips
              options={CATEGORIES.map((c) => ({ value: c.value, label: `${c.emoji} ${c.label}` }))}
              value={category}
              onChange={setCategory}
            />
          </Field>
          <Field label="Qui s'en occupe ?">
            <Chips
              options={[
                { value: null as string | null, label: 'Nous deux' },
                ...members.map((m) => ({ value: m.user_id as string | null, label: m.user_id === userId ? 'Moi' : m.display_name })),
              ]}
              value={assignedTo}
              onChange={setAssignedTo}
            />
          </Field>
          <div className="switch-row">
            <span className="label">Échéance</span>
            <input type="checkbox" className="switch" checked={hasDue} onChange={(e) => setHasDue(e.target.checked)} />
          </div>
          {hasDue ? (
            <>
              <input className="input" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} required />
              <Field label="Rappel">
                <Chips options={REMINDER_OPTIONS} value={remind} onChange={setRemind} />
              </Field>
              {rd ? (
                <p className={rd.getTime() < Date.now() ? 'hint warn' : 'hint'}>
                  {rd.getTime() < Date.now()
                    ? 'Cette date de rappel est déjà passée.'
                    : `Notification le ${rd.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} à ${rd.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} pour ${who}.`}
                </p>
              ) : null}
            </>
          ) : null}
          <Field label="Notes">
            <textarea
              className="input"
              rows={3}
              placeholder="N° de dossier, documents à fournir, lien…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
          {msg ? <p className="notice">{msg}</p> : null}
          {task ? (
            <button type="button" className="btn danger" onClick={remove}>
              Supprimer la tâche
            </button>
          ) : null}
        </div>
      </form>
    </div>
  );
}
