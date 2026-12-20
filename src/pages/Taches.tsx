import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Chips } from '../components/ui';
import { readCache, writeCache } from '../lib/cache';
import { formatDue, isOverdue } from '../lib/dates';
import { useLiveRefetch } from '../lib/realtime';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';
import { CATEGORIES, type Task } from '../lib/types';
import TaskEditor from './TaskEditor';

type Filter = 'all' | 'me' | 'partner' | 'both';

export default function Taches() {
  const { household, userId, members, memberName } = useSession();
  const hid = household!.id;
  const cacheKey = `foyer:taches:${hid}`;
  const [tasks, setTasks] = useState<Task[]>(() => readCache(cacheKey, []));
  const [filter, setFilter] = useState<Filter>('all');
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState<Task | 'new' | null>(null);
  const partner = members.find((m) => m.user_id !== userId);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('tasks')
      .select('*')
      .eq('household_id', hid)
      .order('due_at', { ascending: true, nullsFirst: false });
    if (data) {
      setTasks(data as Task[]);
      writeCache(cacheKey, data);
    }
  }, [hid, cacheKey]);

  useEffect(() => {
    load();
  }, [load]);
  useLiveRefetch('tasks', hid, load);

  const groups = useMemo(() => {
    const match = (t: Task) =>
      filter === 'all' ||
      (filter === 'me' && t.assigned_to === userId) ||
      (filter === 'partner' && !!partner && t.assigned_to === partner.user_id) ||
      (filter === 'both' && t.assigned_to === null);
    const visible = tasks.filter(match);
    const open = visible.filter((t) => !t.done);
    return {
      late: open.filter((t) => isOverdue(t.due_at)),
      next: open.filter((t) => t.due_at && !isOverdue(t.due_at)),
      none: open.filter((t) => !t.due_at),
      done: visible.filter((t) => t.done).sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? '')),
    };
  }, [tasks, filter, userId, partner]);

  async function toggleDone(t: Task) {
    const done = !t.done;
    const done_at = done ? new Date().toISOString() : null;
    setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, done, done_at } : x)));
    const { error } = await supabase.from('tasks').update({ done, done_at }).eq('id', t.id);
    if (error) {
      alert('Impossible sans connexion.');
      load();
    }
  }

  const row = (t: Task) => {
    const cat = CATEGORIES.find((c) => c.value === t.category);
    const late = !t.done && isOverdue(t.due_at);
    return (
      <div key={t.id} className={`row${t.done ? ' done' : ''}`} onClick={() => setEditing(t)}>
        <Check round checked={t.done} onClick={() => toggleDone(t)} />
        <div className="grow">
          <div className="name">
            {cat?.emoji} {t.title}
          </div>
          <div className="meta-row">
            <span className="badge">{memberName(t.assigned_to)}</span>
            {t.due_at ? <span className={late ? 'meta late' : 'meta'}>{formatDue(t.due_at)}</span> : null}
            {t.remind_days_before != null && t.due_at && !t.done ? <span className="meta">🔔</span> : null}
          </div>
        </div>
      </div>
    );
  };

  const section = (title: string, list: Task[], cls = '') =>
    list.length ? (
      <>
        <div className={`section-head ${cls}`}>
          <span>{title}</span>
        </div>
        {list.map(row)}
      </>
    ) : null;

  const empty = !groups.late.length && !groups.next.length && !groups.none.length;

  return (
    <div className="page">
      <h1 className="h1">Tâches</h1>
      <Chips
        options={[
          { value: 'all' as Filter, label: 'Toutes' },
          { value: 'me' as Filter, label: 'Moi' },
          ...(partner ? [{ value: 'partner' as Filter, label: partner.display_name }] : []),
          { value: 'both' as Filter, label: 'Nous deux' },
        ]}
        value={filter}
        onChange={setFilter}
      />
      {section('En retard', groups.late, 'danger')}
      {section('À venir', groups.next)}
      {section('Sans échéance', groups.none)}
      {empty ? <p className="empty">Rien à faire 🎉 Ajoutez une démarche, un rendez-vous, un papier à renvoyer…</p> : null}
      {groups.done.length ? (
        <>
          <div className="section-head">
            <span>Terminées ({groups.done.length})</span>
            <button className="link" onClick={() => setShowDone((v) => !v)}>
              {showDone ? 'Masquer' : 'Afficher'}
            </button>
          </div>
          {showDone ? groups.done.map(row) : null}
        </>
      ) : null}

      <button className="fab" onClick={() => setEditing('new')}>
        ＋ Nouvelle tâche
      </button>
      {editing ? (
        <TaskEditor
          task={editing === 'new' ? null : editing}
          onClose={(changed) => {
            setEditing(null);
            if (changed) load();
          }}
        />
      ) : null}
    </div>
  );
}
