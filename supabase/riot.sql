-- =====================================================================
-- DuoUp - Integração com a Riot
-- Rode no SQL Editor DEPOIS do schema.sql.
-- =====================================================================

-- Dados que vêm da API da Riot (só a Edge Function "riot" escreve aqui)
alter table public.profiles
  add column if not exists riot_platform      text,          -- ex.: br1
  add column if not exists profile_icon_id    int,
  add column if not exists summoner_level     int,
  add column if not exists rank_solo          jsonb,         -- { tier, rank, lp, wins, losses }
  add column if not exists rank_flex          jsonb,
  add column if not exists top_mastery        jsonb not null default '[]'::jsonb,
  add column if not exists recent_form        jsonb,         -- { results: ['W','L',...], streak: 3, streakType: 'W' }
  add column if not exists riot_synced_at     timestamptz;

-- O usuário não pode forjar dados da Riot pelo site: só o backend (service_role) altera
create or replace function public.protect_riot_fields()
returns trigger language plpgsql as $$
begin
  if auth.role() = 'authenticated' then
    new.riot_puuid       := old.riot_puuid;
    new.riot_verified    := old.riot_verified;
    new.riot_game_name   := old.riot_game_name;
    new.riot_tag_line    := old.riot_tag_line;
    new.riot_platform    := old.riot_platform;
    new.profile_icon_id  := old.profile_icon_id;
    new.summoner_level   := old.summoner_level;
    new.rank_solo        := old.rank_solo;
    new.rank_flex        := old.rank_flex;
    new.top_mastery      := old.top_mastery;
    new.recent_form      := old.recent_form;
    new.riot_synced_at   := old.riot_synced_at;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- Verificações em andamento: "troque seu ícone para X para provar que a conta é sua"
create table if not exists public.riot_link_requests (
  user_id        uuid primary key references public.profiles (id) on delete cascade,
  puuid          text not null,
  game_name      text not null,
  tag_line       text not null,
  platform       text not null,
  expected_icon  int  not null,
  created_at     timestamptz not null default now()
);

alter table public.riot_link_requests enable row level security;

drop policy if exists "riot link: ver o meu" on public.riot_link_requests;
create policy "riot link: ver o meu" on public.riot_link_requests
  for select using (auth.uid() = user_id);

grant select on public.riot_link_requests to authenticated;

-- O backend (Edge Function) usa o papel service_role; ele também precisa de permissão nas tabelas
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
