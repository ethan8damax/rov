-- Day-of-month scheduling: when income lands and when bills leave.
--
-- Run this in Supabase → SQL Editor. The repo has no migration runner yet, so
-- this file is the record of the change; applying it is manual for now.
-- Safe to re-run.

alter table recurring_payments add column if not exists due_day smallint;
alter table income_sources     add column if not exists pay_day smallint;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'recurring_payments_due_day_check') then
    alter table recurring_payments
      add constraint recurring_payments_due_day_check check (due_day between 1 and 31);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'income_sources_pay_day_check') then
    alter table income_sources
      add constraint income_sources_pay_day_check check (pay_day between 1 and 31);
  end if;
end $$;

comment on column recurring_payments.due_day is 'Day of month the bill is paid (1-31). Null = no date set.';
comment on column income_sources.pay_day      is 'Day of month the income lands (1-31). Null = no date set.';
