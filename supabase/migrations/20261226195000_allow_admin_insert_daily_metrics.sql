drop policy if exists "Enabled admins can insert metrics" on public.daily_metrics;
create policy "Enabled admins can insert metrics"
on public.daily_metrics
for insert
to authenticated
with check ((select public.is_admin()));
