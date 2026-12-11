#!/bin/sh
# Interactive read-only production TLS check. No secrets in arguments or environment.
# Optional second argument: exact session pooler host from the project's Connect panel.
set -eu
if [ "$#" -lt 1 ] || [ "$#" -gt 2 ] || [ ! -f "$1" ] || [ ! -t 0 ]; then
 printf '%s\n' 'Usage: sh operator-tls-preflight.sh /path/to/trusted-supabase-root.crt [dashboard-session-pooler-host]' >&2
 exit 1
fi
host=db.pzpqkcaqqkkglvbatosc.supabase.co
user=astral_publisher_login
if [ "$#" = 2 ]; then
 host=$2
 printf '%s\n' "$host" | grep -Eq '^aws-[0-9]+-ap-southeast-1\.pooler\.supabase\.com$' || { echo 'Invalid session pooler host; copy it from the project dashboard' >&2; exit 1; }
 user=astral_publisher_login.pzpqkcaqqkkglvbatosc
fi
unset PGPASSWORD PGSERVICE PGSERVICEFILE PGOPTIONS PGPASSFILE PGHOSTADDR PGSSLCERT PGSSLKEY PGSSLCRL PGSSLCRLDIR
export PGSSLMODE=verify-full PGSSLROOTCERT="$1" PGCONNECT_TIMEOUT=15 PGGSSENCMODE=disable
psql -X -W -h "$host" -p 5432 -U "$user" -d postgres -v ON_ERROR_STOP=1 \
 -c '\conninfo' \
 -c "begin read only; set local statement_timeout='10s'; set local role astral_publisher_worker; select session_user, current_user, ssl as database_hop_tls from pg_stat_ssl where pid=pg_backend_pid(); select 1/(case when session_user='astral_publisher_login' and current_user='astral_publisher_worker' and exists(select 1 from pg_stat_ssl where pid=pg_backend_pid() and ssl) then 1 else 0 end) as database_role_and_tls_verified; rollback;"
printf '%s\n' 'TLS_AND_ROLE_PREFLIGHT_PASS (verify-full connection; database hop TLS and role verified)'
