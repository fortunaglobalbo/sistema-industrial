begin;
alter table public.transactions add column if not exists observations text not null default '';
alter table public.transactions add constraint transactions_observations_length check (char_length(observations) <= 3000);
notify pgrst, 'reload schema';
commit;
