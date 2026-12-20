// Supabase Edge Function « send-reminders »
// - appelée toutes les 15 min par pg_cron (en-tête x-cron-secret) : envoie les rappels de tâches arrivés à échéance ;
// - appelée depuis l'appli avec { test: true } (utilisateur connecté) : envoie une notification de test.
//
// Secrets à définir (Edge Functions > Secrets) : VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:...), CRON_SECRET
// SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis automatiquement par Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};

webpush.setVapidDetails(
  Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.com',
  Deno.env.get('VAPID_PUBLIC_KEY')!,
  Deno.env.get('VAPID_PRIVATE_KEY')!,
);

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };

async function pushTo(userIds: string[], payload: Record<string, unknown>): Promise<number> {
  if (!userIds.length) return 0;
  const { data: subs } = await admin.from('push_subscriptions').select('*').in('user_id', userIds);
  let sent = 0;
  for (const s of (subs ?? []) as Sub[]) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload),
        { TTL: 60 * 60 * 24 },
      );
      sent++;
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('id', s.id); // appareil désabonné
      else console.error('push error', code, (err as Error).message);
    }
  }
  return sent;
}

const fmt = (d: Date) =>
  d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }) +
  ' à ' +
  d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });

async function runReminders() {
  const now = Date.now();
  const { data: tasks, error } = await admin
    .from('tasks')
    .select('id, household_id, title, assigned_to, due_at, remind_days_before')
    .eq('done', false)
    .is('reminder_sent_at', null)
    .not('due_at', 'is', null)
    .not('remind_days_before', 'is', null);
  if (error) throw error;

  let sent = 0;
  let processed = 0;
  for (const t of tasks ?? []) {
    const due = new Date(t.due_at);
    const remindAt = due.getTime() - t.remind_days_before * 86_400_000;
    if (remindAt > now) continue; // pas encore l'heure
    processed++;
    // Trop tard (échéance passée depuis plus d'un jour) : on marque sans notifier.
    if (now - due.getTime() < 86_400_000) {
      let users: string[] = t.assigned_to ? [t.assigned_to] : [];
      if (!t.assigned_to) {
        const { data: m } = await admin.from('household_members').select('user_id').eq('household_id', t.household_id);
        users = (m ?? []).map((x: { user_id: string }) => x.user_id);
      }
      const body = t.remind_days_before === 0 ? "C'est maintenant." : `Échéance : ${fmt(due)}`;
      sent += await pushTo(users, { title: `⏰ ${t.title}`, body, tag: `task-${t.id}`, url: '/?onglet=taches' });
    }
    await admin.from('tasks').update({ reminder_sent_at: new Date().toISOString() }).eq('id', t.id);
  }
  return { processed, sent };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

  try {
    const body = await req.json().catch(() => ({}));

    if (body?.test) {
      const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
      const { data, error } = await admin.auth.getUser(token);
      if (error || !data.user) return json({ error: 'Non connecté' }, 401);
      const sent = await pushTo([data.user.id], {
        title: '🔔 Test réussi',
        body: 'Les rappels du foyer arriveront ici.',
        url: '/?onglet=foyer',
      });
      return json({ sent });
    }

    if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) return json({ error: 'Interdit' }, 403);
    return json(await runReminders());
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
