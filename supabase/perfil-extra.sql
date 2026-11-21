-- =====================================================================
-- DuoUp - Fundo do perfil, honra e Clash (declarados pelo jogador)
-- Rode no SQL Editor depois do riot.sql.
-- =====================================================================

alter table public.profiles
  -- skin escolhida para o banner: { championId: 'Vayne', num: 11, name: 'Vayne Sentinela' }
  add column if not exists banner_skin     jsonb,
  -- a API pública da Riot não informa estes dados, então são declarados pelo jogador
  add column if not exists honor_level     smallint check (honor_level between 0 and 5),
  add column if not exists clash_trophies  smallint not null default 0 check (clash_trophies between 0 and 999),
  add column if not exists clash_best_tier smallint check (clash_best_tier between 1 and 4);
