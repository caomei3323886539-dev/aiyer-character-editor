begin;
insert into auth.users(id) values ('40000000-0000-4000-8000-000000000001'),('40000000-0000-4000-8000-000000000002');
insert into astral_online.accounts(user_id,nickname) values ('40000000-0000-4000-8000-000000000001','Wallet A'),('40000000-0000-4000-8000-000000000002','Wallet B');
do $$
declare a uuid:='40000000-0000-4000-8000-000000000001'; b uuid:='40000000-0000-4000-8000-000000000002';
begin
 if astral_wallet_private.post_entry(a,'starstone',50,'event-alpha-1','award')<>50 then raise exception 'credit';end if;
 if astral_wallet_private.post_entry(a,'starstone',-25,'event-alpha-2','spend')<>25 then raise exception 'debit';end if;
 if astral_wallet_private.post_entry(a,'starstone',50,'event-alpha-1','award')<>50 then raise exception 'replay';end if;
 begin perform astral_wallet_private.post_entry(a,'inmana',50,'event-alpha-1','award');raise exception 'conflicting replay accepted';exception when unique_violation then null;end;
 begin perform astral_wallet_private.post_entry(a,'starstone',-26,'event-alpha-3','spend');raise exception 'overdraw accepted';exception when invalid_parameter_value then null;end;
 if astral_wallet_private.post_entry(b,'inmana',999999999999999,'event-alpha-1','award')<>999999999999999 then raise exception 'cap';end if;
 begin perform astral_wallet_private.post_entry(b,'inmana',1,'event-beta-2','award');raise exception 'overflow accepted';exception when invalid_parameter_value then null;end;
 if (select count(*) from astral_online.wallet_entries)<>3 then raise exception 'duplicate or failed entries persisted';end if;
 if has_function_privilege('anon','public.astral_wallet()','execute') or has_function_privilege('service_role','public.astral_wallet()','execute') or
    has_function_privilege('authenticated','astral_wallet_private.post_entry(uuid,text,bigint,text,text)','execute') or
    has_function_privilege('service_role','astral_wallet_private.post_entry(uuid,text,bigint,text,text)','execute') or
    has_table_privilege('authenticated','astral_online.wallet_entries','insert,update,delete') or
    has_table_privilege('service_role','astral_online.wallet_entries','insert,update,delete') then raise exception 'unexpected grant';end if;
end $$;
select set_config('request.jwt.claim.sub','40000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $$ declare j jsonb:=public.astral_wallet();begin
 if j->'balances' is distinct from '{"inmana":"0","starstone":"25"}'::jsonb or jsonb_array_length(j->'entries')<>2
  or j#>>'{entries,0,delta}' is distinct from '-25' or j::text like '%event-alpha%' then raise exception 'incorrect player projection';end if;
 if (select count(entry_id) from astral_online.wallet_entries where user_id='40000000-0000-4000-8000-000000000002')<>0 then raise exception 'cross-account visibility';end if;
end $$;
select set_config('request.jwt.claim.sub','40000000-0000-4000-8000-000000000002',true);
do $$ begin
 if public.astral_wallet()#>>'{balances,inmana}' is distinct from '999999999999999' then raise exception 'incorrect second account';end if;
end $$;
reset role;
update astral_online.accounts set status='suspended' where user_id='40000000-0000-4000-8000-000000000002';
set local role authenticated;
do $$ begin
 if public.astral_wallet() is not null or (select count(entry_id) from astral_online.wallet_entries)<>0 then raise exception 'suspended wallet visible';end if;
end $$;
reset role;
rollback;
