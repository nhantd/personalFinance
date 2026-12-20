-- Monae is a UK personal finance app: default new profiles to GBP.
alter table public.profiles
  alter column default_currency set default 'GBP';

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, display_name, default_currency)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
      nullif(trim(new.raw_user_meta_data->>'name'), ''),
      nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
      split_part(new.email, '@', 1)
    ),
    coalesce(new.raw_user_meta_data->>'default_currency', 'GBP')
  );
  return new;
end;
$$ language plpgsql security definer;

-- Prefer GBP for existing users who never changed away from the old USD default
-- and whose connected accounts (if any) are all GBP.
update public.profiles p
set default_currency = 'GBP'
where p.default_currency = 'USD'
  and not exists (
    select 1
    from public.accounts a
    where a.user_id = p.id
      and upper(a.currency) <> 'GBP'
  );
