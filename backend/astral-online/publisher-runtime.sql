-- Candidate runtime hardening. No production login or password is created here.
begin;
-- The ordinary gateway may provision nickname/user_id only, not grant itself authority.
revoke insert,update on astral_online.accounts from service_role;
grant insert(user_id,nickname) on astral_online.accounts to service_role;
-- Only an owner-controlled DB session can create/revoke approvals. Worker cannot mutate them.
revoke insert,update,delete,truncate on astral_release_private.approvals from astral_publisher_worker;
commit;
