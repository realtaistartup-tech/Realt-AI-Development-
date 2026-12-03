-- Deletes shared reports every night once their 30 days are up, so a client's
-- answers are never kept longer than promised. (The app also deletes expired
-- reports whenever a report is shared or an old link is opened.)
create extension if not exists pg_cron;

select cron.schedule(
  'delete-expired-shared-reports',
  '17 3 * * *',
  $$delete from public.shared_reports where expires_at < now()$$
);
