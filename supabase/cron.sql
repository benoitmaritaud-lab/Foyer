-- Planifie l'envoi des rappels toutes les 15 minutes.
-- Avant d'exécuter : Database > Extensions, activez « pg_cron » et « pg_net ».
-- Remplacez VOTRE-PROJET et VOTRE-SECRET (le même que le secret CRON_SECRET de la fonction).
select cron.unschedule('foyer-rappels') where exists (select 1 from cron.job where jobname = 'foyer-rappels');
select cron.schedule(
  'foyer-rappels',
  '*/15 * * * *',
  $$
  select net.http_post(
    url     := 'https://VOTRE-PROJET.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'VOTRE-SECRET'),
    body    := '{}'::jsonb
  );
  $$
);
