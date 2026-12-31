-- 0003: retire Google sign-in for good.
-- No route, component or environment variable can create or use a Google account any more,
-- so the schema stops allowing one and the now-unused OAuth state table is dropped.

drop table if exists oauth_states;

-- Google accounts could only sign in through the removed OAuth flow. The database currently has
-- none, so this is a safety net that keeps the provider check below satisfiable.
delete from users where provider = 'google';

alter table users drop constraint if exists users_provider_check;
alter table users add constraint users_provider_check check (provider in ('email', 'guest'));

alter table users drop constraint if exists users_provider_shape;
alter table users add constraint users_provider_shape check (
  (provider = 'email' and provider_subject is not null and password_hash is not null and email is not null)
  or (provider = 'guest' and email is null and password_hash is null and provider_subject is null)
);
