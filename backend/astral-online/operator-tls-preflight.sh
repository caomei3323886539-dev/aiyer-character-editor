#!/bin/sh
# Interactive, read-only production TLS check. No secrets in arguments or environment.
set -eu
[ "$#" = 1 ] && [ -f "$1" ] && [ -t 0 ] || { printf '%s\n' 'Usage: sh operator-tls-preflight.sh /path/to/trusted-supabase-root.crt (interactive terminal)'; exit 1; }
unset PGPASSWORD PGSERVICE PGSERVICEFILE PGOPTIONS PGPASSFILE
export PGSSLMODE=verify-full PGSSLROOTCERT="$1" PGCONNECT_TIMEOUT=10
psql -X -W -h db.pzpqkcaqqkkglvbatosc.supabase.co -p 5432 -U astral_publisher_login -d postgres -v ON_ERROR_STOP=1 <<'SQL'
begin read only;
set local statement_timeout='10s';
set local role astral_publisher_worker;
select 1/(case when session_user='astral_publisher_login' and current_user='astral_publisher_worker' and exists(select 1 from pg_stat_ssl where pid=pg_backend_pid() and ssl) then 1 else 0 end) as tls_and_role_verified;
select 'TLS_AND_ROLE_PREFLIGHT_PASS' as result;
rollback;
SQL
