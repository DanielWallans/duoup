-- #####################################################################
-- DuoUp - SETUP COMPLETO DO BANCO (Supabase)
--
-- Como usar: copie ESTE ARQUIVO INTEIRO, cole no SQL Editor do Supabase
-- e clique em Run. Pode rodar quantas vezes quiser: tudo usa
-- "if not exists", "create or replace" e "drop ... if exists".
--
-- Sempre que um recurso novo for adicionado ao DuoUp, ele entra aqui,
-- no fim do arquivo. Basta rodar o arquivo inteiro de novo.
--
-- Seções:
--   1. Base: perfis, amizades, feedback, chats e fila (tabelas)
--   2. Permissões das tabelas
--   3. Integração com a Riot
--   4. Fundo do perfil, honra e Clash
--   5. Fila de duo (matchmaking)
--   6. Feed da Taverna (posts, curtidas, comentários e prints)
--   7. Avaliação depois do duo
--   8. Moderação: denúncias, bloqueios e limite de envio
--   9. Painel de moderação (administradores e banimento)
--  10. Notificações, histórico de duos e estatísticas da fila
--  11. Mensagens privadas lidas e não lidas
--  12. Suporte: tickets de denúncia e de ajuda
--  13. Banimento barra todas as ações (amizade, avaliação, denúncia, perfil, duo)
-- #####################################################################



-- #####################################################################
-- 1. Base
-- #####################################################################

-- =====================================================================
-- DuoUp - Schema do Supabase
-- Como usar: Supabase Dashboard -> SQL Editor -> cole este arquivo -> Run
-- Pode rodar de novo sem problema (usa IF NOT EXISTS / OR REPLACE).
-- =====================================================================

-- ---------------------------------------------------------------------
-- PERFIS (1 por usuário do Supabase Auth)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  nickname        text not null check (char_length(nickname) between 2 and 24),
  bio             text not null default '' check (char_length(bio) <= 500),
  avatar_url      text,
  elo_solo        text not null default '',
  elo_flex        text not null default '',
  role_primary    text check (role_primary in ('Top','Jungle','Mid','ADC','Support')),
  role_secondary  text check (role_secondary in ('Top','Jungle','Mid','ADC','Support')),
  top_champions   jsonb not null default '[]'::jsonb,
  -- Campos para a integração com a Riot (preenchidos pelo backend no futuro)
  riot_game_name  text,
  riot_tag_line   text,
  riot_puuid      text unique,
  riot_verified   boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles: leitura pública" on public.profiles;
create policy "profiles: leitura pública" on public.profiles
  for select using (true);

drop policy if exists "profiles: dono atualiza" on public.profiles;
create policy "profiles: dono atualiza" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "profiles: dono cria" on public.profiles;
create policy "profiles: dono cria" on public.profiles
  for insert with check (auth.uid() = id);

-- Usuário não pode marcar a própria conta Riot como verificada pelo frontend
create or replace function public.protect_riot_fields()
returns trigger language plpgsql as $$
begin
  if auth.role() = 'authenticated' then
    new.riot_puuid    := old.riot_puuid;
    new.riot_verified := old.riot_verified;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists profiles_protect_riot on public.profiles;
create trigger profiles_protect_riot before update on public.profiles
  for each row execute function public.protect_riot_fields();

-- Cria o perfil automaticamente quando alguém se cadastra
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nickname)
  values (
    new.id,
    rpad(left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'nickname'), ''), split_part(new.email, '@', 1)), 24), 2, '_')
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- FEEDBACK / REPUTAÇÃO (1 avaliação por par de usuários, pode ser trocada)
-- ---------------------------------------------------------------------
create table if not exists public.profile_feedback (
  from_id    uuid not null references public.profiles (id) on delete cascade,
  to_id      uuid not null references public.profiles (id) on delete cascade,
  type       text not null check (type in ('bomCompanheiro','estrategico','jogouMuito','toxico','afk')),
  created_at timestamptz not null default now(),
  primary key (from_id, to_id),
  check (from_id <> to_id)
);

alter table public.profile_feedback enable row level security;

drop policy if exists "feedback: ver os meus" on public.profile_feedback;
create policy "feedback: ver os meus" on public.profile_feedback
  for select using (auth.uid() = from_id);

drop policy if exists "feedback: criar" on public.profile_feedback;
create policy "feedback: criar" on public.profile_feedback
  for insert with check (auth.uid() = from_id);

drop policy if exists "feedback: trocar" on public.profile_feedback;
create policy "feedback: trocar" on public.profile_feedback
  for update using (auth.uid() = from_id) with check (auth.uid() = from_id);

-- Contagem pública sem expor QUEM avaliou
create or replace function public.feedback_counts(target uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(type, total), '{}'::jsonb)
  from (select type, count(*) as total from profile_feedback where to_id = target group by type) t;
$$;
grant execute on function public.feedback_counts(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------
-- AMIZADES
-- ---------------------------------------------------------------------
create table if not exists public.friendships (
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending','accepted')),
  created_at   timestamptz not null default now(),
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);

-- Impede pedido duplicado no sentido inverso (A->B e B->A)
create unique index if not exists friendships_pair_uniq
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

alter table public.friendships enable row level security;

drop policy if exists "friendships: participantes veem" on public.friendships;
create policy "friendships: participantes veem" on public.friendships
  for select using (auth.uid() in (requester_id, addressee_id));

drop policy if exists "friendships: enviar pedido" on public.friendships;
create policy "friendships: enviar pedido" on public.friendships
  for insert with check (auth.uid() = requester_id and status = 'pending');

drop policy if exists "friendships: aceitar" on public.friendships;
create policy "friendships: aceitar" on public.friendships
  for update using (auth.uid() = addressee_id) with check (auth.uid() = addressee_id);

drop policy if exists "friendships: remover" on public.friendships;
create policy "friendships: remover" on public.friendships
  for delete using (auth.uid() in (requester_id, addressee_id));

create or replace function public.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where status = 'accepted'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  );
$$;

-- ---------------------------------------------------------------------
-- CHAT GERAL + REAÇÕES
-- ---------------------------------------------------------------------
create table if not exists public.general_messages (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  text       text not null check (char_length(text) between 1 and 1000),
  reply_to   bigint references public.general_messages (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists general_messages_created_idx on public.general_messages (created_at desc);

alter table public.general_messages enable row level security;

drop policy if exists "general: leitura pública" on public.general_messages;
create policy "general: leitura pública" on public.general_messages
  for select using (true);

drop policy if exists "general: enviar" on public.general_messages;
create policy "general: enviar" on public.general_messages
  for insert with check (auth.uid() = user_id);

drop policy if exists "general: apagar a minha" on public.general_messages;
create policy "general: apagar a minha" on public.general_messages
  for delete using (auth.uid() = user_id);

create table if not exists public.message_reactions (
  message_id bigint not null references public.general_messages (id) on delete cascade,
  user_id    uuid   not null references public.profiles (id) on delete cascade,
  emoji      text   not null check (emoji in ('👍','❤️','😂','👎')),
  primary key (message_id, user_id, emoji)
);

alter table public.message_reactions enable row level security;

drop policy if exists "reactions: leitura pública" on public.message_reactions;
create policy "reactions: leitura pública" on public.message_reactions
  for select using (true);

drop policy if exists "reactions: reagir" on public.message_reactions;
create policy "reactions: reagir" on public.message_reactions
  for insert with check (auth.uid() = user_id);

drop policy if exists "reactions: desfazer" on public.message_reactions;
create policy "reactions: desfazer" on public.message_reactions
  for delete using (auth.uid() = user_id);

-- ---------------------------------------------------------------------
-- CHAT PRIVADO (só entre amigos)
-- ---------------------------------------------------------------------
create table if not exists public.private_messages (
  id           bigint generated always as identity primary key,
  sender_id    uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  text         text not null check (char_length(text) between 1 and 1000),
  created_at   timestamptz not null default now()
);
create index if not exists private_messages_pair_idx
  on public.private_messages (least(sender_id, recipient_id), greatest(sender_id, recipient_id), created_at);

alter table public.private_messages enable row level security;

drop policy if exists "dm: participantes veem" on public.private_messages;
create policy "dm: participantes veem" on public.private_messages
  for select using (auth.uid() in (sender_id, recipient_id));

drop policy if exists "dm: enviar para amigo" on public.private_messages;
create policy "dm: enviar para amigo" on public.private_messages
  for insert with check (auth.uid() = sender_id and public.are_friends(sender_id, recipient_id));

-- ---------------------------------------------------------------------
-- FILA DE DUO (base para o matchmaking - próxima etapa)
-- ---------------------------------------------------------------------
create table if not exists public.duo_queue (
  user_id       uuid primary key references public.profiles (id) on delete cascade,
  queue_type    text not null default 'solo' check (queue_type in ('solo','flex')),
  my_role       text not null check (my_role in ('Top','Jungle','Mid','ADC','Support','Fill')),
  wanted_role   text not null check (wanted_role in ('Top','Jungle','Mid','ADC','Support','Fill')),
  mood          text not null default 'casual' check (mood in ('tryhard','casual','tilt')),
  uses_mic      boolean not null default false,
  joined_at     timestamptz not null default now()
);

alter table public.duo_queue enable row level security;

drop policy if exists "queue: ver a minha" on public.duo_queue;
create policy "queue: ver a minha" on public.duo_queue
  for select using (auth.uid() = user_id);

drop policy if exists "queue: entrar" on public.duo_queue;
create policy "queue: entrar" on public.duo_queue
  for insert with check (auth.uid() = user_id);

drop policy if exists "queue: sair" on public.duo_queue;
create policy "queue: sair" on public.duo_queue
  for delete using (auth.uid() = user_id);

create table if not exists public.duo_matches (
  id         bigint generated always as identity primary key,
  player_a   uuid not null references public.profiles (id) on delete cascade,
  player_b   uuid not null references public.profiles (id) on delete cascade,
  status     text not null default 'proposed' check (status in ('proposed','accepted','declined','expired')),
  a_accepted boolean not null default false,
  b_accepted boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.duo_matches enable row level security;

drop policy if exists "matches: participantes veem" on public.duo_matches;
create policy "matches: participantes veem" on public.duo_matches
  for select using (auth.uid() in (player_a, player_b));
-- Criação/atualização de matches fica a cargo do backend (service_role).

-- ---------------------------------------------------------------------
-- REALTIME
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['general_messages','message_reactions','private_messages','friendships','duo_matches'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- PERMISSÕES
-- ---------------------------------------------------------------------
-- Permissões das tabelas (o RLS continua decidindo QUAIS linhas cada um vê/altera)
grant usage on schema public to anon, authenticated;

grant select on public.profiles, public.general_messages, public.message_reactions to anon;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.profile_feedback to authenticated;
grant select, insert, update, delete on public.friendships to authenticated;
grant select, insert, delete on public.general_messages to authenticated;
grant select, insert, delete on public.message_reactions to authenticated;
grant select, insert on public.private_messages to authenticated;
grant select, insert, delete on public.duo_queue to authenticated;
grant select on public.duo_matches to authenticated;

grant execute on function public.feedback_counts(uuid) to anon, authenticated;
grant execute on function public.are_friends(uuid, uuid) to authenticated;


-- #####################################################################
-- 2. Permissões
-- #####################################################################

-- Permissões das tabelas (o RLS continua decidindo QUAIS linhas cada um vê/altera)
grant usage on schema public to anon, authenticated;

grant select on public.profiles, public.general_messages, public.message_reactions to anon;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.profile_feedback to authenticated;
grant select, insert, update, delete on public.friendships to authenticated;
grant select, insert, delete on public.general_messages to authenticated;
grant select, insert, delete on public.message_reactions to authenticated;
grant select, insert on public.private_messages to authenticated;
grant select, insert, delete on public.duo_queue to authenticated;
grant select on public.duo_matches to authenticated;

grant execute on function public.feedback_counts(uuid) to anon, authenticated;
grant execute on function public.are_friends(uuid, uuid) to authenticated;

-- backend (Edge Functions com service_role)
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;


-- #####################################################################
-- 3. Riot
-- #####################################################################

-- =====================================================================
-- DuoUp - Integração com a Riot
-- (parte do setup.sql)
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


-- #####################################################################
-- 4. Perfil extra
-- #####################################################################

-- =====================================================================
-- DuoUp - Fundo do perfil, honra e Clash (declarados pelo jogador)
-- (parte do setup.sql)
-- =====================================================================

alter table public.profiles
  -- skin escolhida para o banner: { championId: 'Vayne', num: 11, name: 'Vayne Sentinela' }
  add column if not exists banner_skin     jsonb,
  -- a API pública da Riot não informa estes dados, então são declarados pelo jogador
  add column if not exists honor_level     smallint check (honor_level between 0 and 5),
  add column if not exists clash_trophies  smallint not null default 0 check (clash_trophies between 0 and 999),
  add column if not exists clash_best_tier smallint check (clash_best_tier between 1 and 4);


-- #####################################################################
-- 5. Fila de duo
-- #####################################################################

-- =====================================================================
-- DuoUp - Fila de duo (matchmaking)
-- (parte do setup.sql)
--
-- Como funciona:
--  * queue_join  : entra na fila e já tenta achar um duo
--  * queue_poll  : o site chama a cada poucos segundos; expira propostas
--                  vencidas, tenta achar duo e devolve o estado atual
--  * match_respond: aceitar ou recusar a proposta (20s para responder)
--  * queue_leave : sai da fila
-- Regras de compatibilidade:
--  * mesma fila (Solo/Duo ou Flex) e conta Riot vinculada
--  * elo a no máximo 1 tier de distância (sem elo joga com até Ouro)
--  * rotas que se completam (o que eu jogo = o que o outro quer, ou Fill)
--  * mesmo clima (tryhard / de boa / sair do tilt); após 60s na fila
--    o clima deixa de ser exigido
--  * prioridade: mesma fase (os dois vindo de vitórias ou de derrotas),
--    elo mais próximo, quem espera há mais tempo
-- =====================================================================

alter table public.duo_queue
  add column if not exists status   text not null default 'searching' check (status in ('searching','matched')),
  add column if not exists match_id bigint references public.duo_matches (id) on delete set null;

alter table public.duo_matches
  add column if not exists queue_type text not null default 'solo';

-- modos: solo (Solo/Duo), flex, normal (escolha alternada) e aram
alter table public.duo_queue drop constraint if exists duo_queue_queue_type_check;
alter table public.duo_queue add constraint duo_queue_queue_type_check
  check (queue_type in ('solo', 'flex', 'normal', 'aram'));

-- ---------------------------------------------------------------------
-- Elo em número: Ferro=0 ... Desafiante=9 ; sem elo = -1
-- ---------------------------------------------------------------------
create or replace function public.tier_index(r jsonb)
returns int language sql immutable as $$
  select case r ->> 'tier'
    when 'IRON' then 0 when 'BRONZE' then 1 when 'SILVER' then 2 when 'GOLD' then 3
    when 'PLATINUM' then 4 when 'EMERALD' then 5 when 'DIAMOND' then 6
    when 'MASTER' then 7 when 'GRANDMASTER' then 8 when 'CHALLENGER' then 9
    else -1 end;
$$;

-- posição fina para ordenar por proximidade (tier*4 + divisão)
create or replace function public.elo_score(r jsonb)
returns int language sql immutable as $$
  select case when public.tier_index(r) < 0 then 8
    else public.tier_index(r) * 4 + case r ->> 'rank' when 'IV' then 0 when 'III' then 1 when 'II' then 2 else 3 end
  end;
$$;

-- ranqueadas: no máximo 1 tier de diferença; normal: 2; aram: 3 (só para não juntar extremos)
drop function if exists public.tiers_compatible(int, int);
create or replace function public.tiers_compatible(a int, b int, max_gap int default 1)
returns boolean language sql immutable as $$
  select case when a < 0 or b < 0 then greatest(a, b) <= 2 + max_gap else abs(a - b) <= max_gap end;
$$;

-- ---------------------------------------------------------------------
-- Tenta formar um duo para o usuário. Devolve o id da proposta ou null.
-- ---------------------------------------------------------------------
create or replace function public.try_match(p_user uuid)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  me        duo_queue%rowtype;
  me_prof   profiles%rowtype;
  me_rank   jsonb;
  gap       int;
  cand      uuid;
  new_match bigint;
begin
  select * into me from duo_queue where user_id = p_user and status = 'searching' for update;
  if not found then return null; end if;
  select * into me_prof from profiles where id = p_user;
  me_rank := case when me.queue_type = 'flex' then me_prof.rank_flex else me_prof.rank_solo end;
  gap := case me.queue_type when 'normal' then 2 when 'aram' then 3 else 1 end;

  select q.user_id into cand
  from duo_queue q
  join profiles p on p.id = q.user_id
  where q.status = 'searching'
    and q.user_id <> p_user
    and q.queue_type = me.queue_type
    and p.riot_verified
    -- rotas (no ARAM não existem)
    and (me.queue_type = 'aram' or (
          (me.my_role = q.wanted_role or q.wanted_role = 'Fill')
      and (q.my_role = me.wanted_role or me.wanted_role = 'Fill')
      and (me.my_role <> q.my_role or me.my_role = 'Fill')))
    -- elo
    and public.tiers_compatible(
          public.tier_index(me_rank),
          public.tier_index(case when q.queue_type = 'flex' then p.rank_flex else p.rank_solo end),
          gap)
    -- clima (relaxa depois de 60s de espera de qualquer um dos dois)
    and (q.mood = me.mood
         or now() - me.joined_at > interval '60 seconds'
         or now() - q.joined_at > interval '60 seconds')
    -- não juntar de novo quem acabou de recusar/expirar um com o outro
    and not exists (
      select 1 from duo_matches m
      where m.status in ('declined', 'expired')
        and m.created_at > now() - interval '10 minutes'
        and ((m.player_a = p_user and m.player_b = q.user_id) or (m.player_b = p_user and m.player_a = q.user_id))
    )
    -- quem bloqueou (ou foi bloqueado) nunca cai junto na fila (seção 8)
    and not exists (
      select 1 from user_blocks b
      where (b.blocker_id = p_user and b.blocked_id = q.user_id) or (b.blocker_id = q.user_id and b.blocked_id = p_user)
    )
  order by
    ((p.recent_form ->> 'streakType') is not distinct from (me_prof.recent_form ->> 'streakType')) desc,
    (q.mood = me.mood) desc,
    -- quem é bem avaliado depois dos duos sai na frente (seção 5b)
    public.reputation_score(q.user_id) desc,
    abs(public.elo_score(case when q.queue_type = 'flex' then p.rank_flex else p.rank_solo end) - public.elo_score(me_rank)),
    q.joined_at
  limit 1
  for update of q skip locked;

  if cand is null then return null; end if;

  insert into duo_matches (player_a, player_b, queue_type)
  values (p_user, cand, me.queue_type)
  returning id into new_match;

  update duo_queue set status = 'matched', match_id = new_match where user_id in (p_user, cand);
  return new_match;
end $$;

-- ---------------------------------------------------------------------
-- Reputação para a fila (5b): média suavizada das avaliações positivas.
-- Começa em 0,5 e só se afasta disso com várias avaliações, para que
-- uma única nota não pese demais.
-- ---------------------------------------------------------------------
create or replace function public.reputation_score(target uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select (count(*) filter (where type in ('bomCompanheiro', 'estrategico', 'jogouMuito')) + 2.0) / (count(*) + 4.0)
  from profile_feedback where to_id = target;
$$;

-- ---------------------------------------------------------------------
-- Entrar na fila
-- ---------------------------------------------------------------------
create or replace function public.queue_join(p_queue text, p_my_role text, p_wanted_role text, p_mood text, p_mic boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Entre na sua conta para usar a fila.'; end if;
  if not exists (select 1 from profiles where id = uid and riot_verified) then
    raise exception 'Vincule sua conta Riot no perfil para entrar na fila.';
  end if;

  delete from duo_queue where user_id = uid;
  insert into duo_queue (user_id, queue_type, my_role, wanted_role, mood, uses_mic)
  values (uid, p_queue, p_my_role, p_wanted_role, p_mood, coalesce(p_mic, false));

  perform public.try_match(uid);
  return public.queue_poll();
end $$;

-- ---------------------------------------------------------------------
-- Estado atual + manutenção (expira propostas, tenta achar duo)
-- ---------------------------------------------------------------------
create or replace function public.queue_poll()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  m   duo_matches%rowtype;
  me  duo_queue%rowtype;
  accepted_match bigint;
begin
  if uid is null then return jsonb_build_object('status', 'idle'); end if;

  -- propostas vencidas (20s + margem): quem aceitou volta para a fila, quem não respondeu sai
  for m in
    select * from duo_matches
    where status = 'proposed' and created_at < now() - interval '25 seconds'
      and uid in (player_a, player_b)
    for update
  loop
    update duo_matches set status = 'expired' where id = m.id;
    update duo_queue set status = 'searching', match_id = null, joined_at = now()
      where match_id = m.id and ((user_id = m.player_a and m.a_accepted) or (user_id = m.player_b and m.b_accepted));
    delete from duo_queue where match_id = m.id;
  end loop;

  select * into me from duo_queue where user_id = uid;

  if found and me.status = 'searching' then
    perform public.try_match(uid);
    select * into me from duo_queue where user_id = uid;
  end if;

  if not found then
    -- duo aceito nos últimos 2 minutos? mostra a tela de "duo formado"
    select id into accepted_match from duo_matches
      where status = 'accepted' and uid in (player_a, player_b) and created_at > now() - interval '2 minutes'
      order by created_at desc limit 1;
    if accepted_match is not null then
      return jsonb_build_object('status', 'accepted', 'match_id', accepted_match);
    end if;
    return jsonb_build_object('status', 'idle');
  end if;

  return jsonb_build_object(
    'status', me.status,
    'match_id', me.match_id,
    'queue_type', me.queue_type,
    'my_role', me.my_role,
    'wanted_role', me.wanted_role,
    'mood', me.mood,
    'joined_at', me.joined_at,
    'in_queue', (select count(*) from duo_queue where queue_type = me.queue_type)
  );
end $$;

-- ---------------------------------------------------------------------
-- Aceitar / recusar
-- ---------------------------------------------------------------------
create or replace function public.match_respond(p_match bigint, p_accept boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  m   duo_matches%rowtype;
  other uuid;
begin
  select * into m from duo_matches where id = p_match for update;
  if not found or uid not in (m.player_a, m.player_b) then raise exception 'Proposta não encontrada.'; end if;
  if m.status <> 'proposed' then return public.queue_poll(); end if;
  other := case when uid = m.player_a then m.player_b else m.player_a end;

  if not p_accept then
    update duo_matches set status = 'declined' where id = m.id;
    delete from duo_queue where user_id = uid;
    update duo_queue set status = 'searching', match_id = null where user_id = other and match_id = m.id;
    return public.queue_poll();
  end if;

  if uid = m.player_a then
    update duo_matches set a_accepted = true where id = m.id returning * into m;
  else
    update duo_matches set b_accepted = true where id = m.id returning * into m;
  end if;

  if m.a_accepted and m.b_accepted then
    update duo_matches set status = 'accepted' where id = m.id;
    delete from duo_queue where match_id = m.id;
    -- viram amigos automaticamente, para poderem conversar no chat privado
    insert into friendships (requester_id, addressee_id, status)
    values (m.player_a, m.player_b, 'accepted')
    on conflict do nothing;
    update friendships set status = 'accepted'
      where least(requester_id, addressee_id) = least(m.player_a, m.player_b)
        and greatest(requester_id, addressee_id) = greatest(m.player_a, m.player_b);
  end if;

  return public.queue_poll();
end $$;

-- ---------------------------------------------------------------------
-- Sair da fila
-- ---------------------------------------------------------------------
create or replace function public.queue_leave()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); me duo_queue%rowtype;
begin
  select * into me from duo_queue where user_id = uid;
  if found and me.match_id is not null then
    perform public.match_respond(me.match_id, false);
  end if;
  delete from duo_queue where user_id = uid;
  return jsonb_build_object('status', 'idle');
end $$;

-- ---------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------
revoke execute on function public.try_match(uuid) from public, anon, authenticated;
grant execute on function public.queue_join(text, text, text, text, boolean) to authenticated;
grant execute on function public.queue_poll() to authenticated;
grant execute on function public.match_respond(bigint, boolean) to authenticated;
grant execute on function public.queue_leave() to authenticated;
grant select on public.duo_matches to authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;


-- #####################################################################
-- 6. Feed da Taverna
-- #####################################################################

-- =====================================================================
-- DuoUp - Feed da Taverna (posts com prints, curtidas e comentários)
-- (parte do setup.sql)
-- =====================================================================

create table if not exists public.posts (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  body       text not null default '' check (char_length(body) <= 2000),
  images     text[] not null default '{}' check (cardinality(images) <= 4),
  created_at timestamptz not null default now(),
  check (char_length(body) > 0 or cardinality(images) > 0)
);
create index if not exists posts_created_idx on public.posts (created_at desc);

create table if not exists public.post_likes (
  post_id    bigint not null references public.posts (id) on delete cascade,
  user_id    uuid   not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.post_comments (
  id         bigint generated always as identity primary key,
  post_id    bigint not null references public.posts (id) on delete cascade,
  user_id    uuid   not null references public.profiles (id) on delete cascade,
  body       text   not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists post_comments_post_idx on public.post_comments (post_id, created_at);

alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;

-- posts: todos leem; cada um cria e apaga os seus
drop policy if exists "posts: leitura pública" on public.posts;
create policy "posts: leitura pública" on public.posts for select using (true);
drop policy if exists "posts: criar" on public.posts;
create policy "posts: criar" on public.posts for insert with check (auth.uid() = user_id);
drop policy if exists "posts: apagar o meu" on public.posts;
create policy "posts: apagar o meu" on public.posts for delete using (auth.uid() = user_id);

-- curtidas
drop policy if exists "likes: leitura pública" on public.post_likes;
create policy "likes: leitura pública" on public.post_likes for select using (true);
drop policy if exists "likes: curtir" on public.post_likes;
create policy "likes: curtir" on public.post_likes for insert with check (auth.uid() = user_id);
drop policy if exists "likes: descurtir" on public.post_likes;
create policy "likes: descurtir" on public.post_likes for delete using (auth.uid() = user_id);

-- comentários: autor do comentário ou dono do post podem apagar
drop policy if exists "comments: leitura pública" on public.post_comments;
create policy "comments: leitura pública" on public.post_comments for select using (true);
drop policy if exists "comments: comentar" on public.post_comments;
create policy "comments: comentar" on public.post_comments for insert with check (auth.uid() = user_id);
drop policy if exists "comments: apagar" on public.post_comments;
create policy "comments: apagar" on public.post_comments for delete using (
  auth.uid() = user_id or auth.uid() = (select p.user_id from public.posts p where p.id = post_id)
);

grant select on public.posts, public.post_likes, public.post_comments to anon;
grant select, insert, delete on public.posts, public.post_likes, public.post_comments to authenticated;
grant all on public.posts, public.post_likes, public.post_comments to service_role;

-- tempo real para novos posts, curtidas e comentários
do $$
declare t text;
begin
  foreach t in array array['posts','post_likes','post_comments'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Storage: bucket público para os prints (máx. 5 MB, só imagens)
-- Cada usuário só envia/apaga arquivos dentro da pasta com o próprio id.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-images', 'post-images', true, 5242880, array['image/webp','image/jpeg','image/png','image/gif'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "post-images: enviar na minha pasta" on storage.objects;
create policy "post-images: enviar na minha pasta" on storage.objects for insert to authenticated
  with check (bucket_id = 'post-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "post-images: apagar da minha pasta" on storage.objects;
create policy "post-images: apagar da minha pasta" on storage.objects for delete to authenticated
  using (bucket_id = 'post-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "post-images: leitura pública" on storage.objects;
create policy "post-images: leitura pública" on storage.objects for select
  using (bucket_id = 'post-images');


-- #####################################################################
-- 7. Avaliação depois do duo
--
-- 15 minutos depois de um duo formado, cada jogador recebe um card
-- "Como foi jogar com Fulano?". A resposta vira feedback no perfil
-- (profile_feedback, uma avaliação por par) e conta na reputação.
-- "Não chegamos a jogar" só fecha o pedido, sem avaliar.
-- #####################################################################

create table if not exists public.match_reviews (
  match_id    bigint not null references public.duo_matches (id) on delete cascade,
  reviewer_id uuid   not null references public.profiles (id) on delete cascade,
  played      boolean not null default true,
  type        text check (type in ('bomCompanheiro','estrategico','jogouMuito','toxico','afk')),
  created_at  timestamptz not null default now(),
  primary key (match_id, reviewer_id)
);

alter table public.match_reviews enable row level security;

drop policy if exists "match reviews: ver as minhas" on public.match_reviews;
create policy "match reviews: ver as minhas" on public.match_reviews
  for select using (auth.uid() = reviewer_id);

grant select on public.match_reviews to authenticated;
grant all on public.match_reviews to service_role;

-- duos formados que ainda espero avaliar (de 15 min a 7 dias atrás)
create or replace function public.pending_duo_reviews()
returns table (match_id bigint, partner_id uuid, queue_type text, matched_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.id,
         case when m.player_a = auth.uid() then m.player_b else m.player_a end,
         m.queue_type,
         m.created_at
  from duo_matches m
  where m.status = 'accepted'
    and auth.uid() in (m.player_a, m.player_b)
    and m.created_at < now() - interval '15 minutes'
    and m.created_at > now() - interval '7 days'
    and not exists (select 1 from match_reviews r where r.match_id = m.id and r.reviewer_id = auth.uid())
  order by m.created_at desc
  limit 3;
$$;

-- registra a avaliação de um duo
create or replace function public.review_duo(p_match bigint, p_played boolean, p_type text)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  m   duo_matches%rowtype;
  partner uuid;
begin
  select * into m from duo_matches where id = p_match;
  if not found or m.status <> 'accepted' or uid not in (m.player_a, m.player_b) then
    raise exception 'Duo não encontrado.';
  end if;
  if p_played and p_type is null then raise exception 'Escolha uma avaliação.'; end if;
  partner := case when uid = m.player_a then m.player_b else m.player_a end;

  insert into match_reviews (match_id, reviewer_id, played, type)
  values (p_match, uid, p_played, case when p_played then p_type end)
  on conflict (match_id, reviewer_id) do update set played = excluded.played, type = excluded.type, created_at = now();

  if p_played then
    insert into profile_feedback (from_id, to_id, type)
    values (uid, partner, p_type)
    on conflict (from_id, to_id) do update set type = excluded.type, created_at = now();
  end if;
end $$;

grant execute on function public.pending_duo_reviews() to authenticated;
grant execute on function public.review_duo(bigint, boolean, text) to authenticated;

-- #####################################################################
-- 8. Moderação: denúncias, bloqueios e limite de envio
--
-- * Qualquer jogador denuncia um post ou comentário. Com 3 denúncias de
--   pessoas diferentes, o conteúdo some da Taverna (o autor ainda vê).
-- * Bloquear alguém esconde os posts e comentários dessa pessoa para você
--   e impede que vocês dois caiam juntos na fila.
-- * Limite: 5 posts a cada 10 minutos e 10 comentários por minuto.
-- #####################################################################

alter table public.posts         add column if not exists hidden boolean not null default false;
alter table public.post_comments add column if not exists hidden boolean not null default false;

-- conteúdo escondido continua visível só para o autor
drop policy if exists "posts: leitura pública" on public.posts;
create policy "posts: leitura pública" on public.posts for select
  using (not hidden or auth.uid() = user_id);
drop policy if exists "comments: leitura pública" on public.post_comments;
create policy "comments: leitura pública" on public.post_comments for select
  using (not hidden or auth.uid() = user_id);

-- ---------------------------------------------------------------------
-- Denúncias
-- ---------------------------------------------------------------------
create table if not exists public.content_reports (
  id          bigint generated always as identity primary key,
  reporter_id uuid   not null references public.profiles (id) on delete cascade,
  post_id     bigint references public.posts (id) on delete cascade,
  comment_id  bigint references public.post_comments (id) on delete cascade,
  reason      text   not null check (reason in ('spam', 'ofensa', 'odio', 'sexual', 'golpe', 'outro')),
  details     text   check (char_length(details) <= 300),
  created_at  timestamptz not null default now(),
  check ((post_id is null) <> (comment_id is null))
);
create unique index if not exists content_reports_post_uq    on public.content_reports (reporter_id, post_id)    where post_id is not null;
create unique index if not exists content_reports_comment_uq on public.content_reports (reporter_id, comment_id) where comment_id is not null;

alter table public.content_reports enable row level security;
drop policy if exists "reports: ver as minhas" on public.content_reports;
create policy "reports: ver as minhas" on public.content_reports for select using (auth.uid() = reporter_id);
grant select on public.content_reports to authenticated;
grant all on public.content_reports to service_role;

-- denuncia um post ('post') ou comentário ('comment'); 3 denúncias escondem
create or replace function public.report_content(p_kind text, p_id bigint, p_reason text, p_details text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid    uuid := auth.uid();
  author uuid;
  total  int;
begin
  if uid is null then raise exception 'Entre na sua conta para denunciar.'; end if;

  if p_kind = 'post' then
    select user_id into author from posts where id = p_id;
  elsif p_kind = 'comment' then
    select user_id into author from post_comments where id = p_id;
  else
    raise exception 'Tipo inválido.';
  end if;
  if author is null then raise exception 'Este conteúdo não existe mais.'; end if;
  if author = uid then raise exception 'Você não pode denunciar o próprio conteúdo.'; end if;

  if p_kind = 'post' then
    insert into content_reports (reporter_id, post_id, reason, details)
    values (uid, p_id, p_reason, nullif(trim(p_details), ''))
    on conflict do nothing;
    select count(*) into total from content_reports where post_id = p_id;
    if total >= 3 then update posts set hidden = true where id = p_id; end if;
  else
    insert into content_reports (reporter_id, comment_id, reason, details)
    values (uid, p_id, p_reason, nullif(trim(p_details), ''))
    on conflict do nothing;
    select count(*) into total from content_reports where comment_id = p_id;
    if total >= 3 then update post_comments set hidden = true where id = p_id; end if;
  end if;
end $$;
grant execute on function public.report_content(text, bigint, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Bloqueios
-- ---------------------------------------------------------------------
create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.user_blocks enable row level security;
drop policy if exists "blocks: ver os meus" on public.user_blocks;
create policy "blocks: ver os meus" on public.user_blocks for select using (auth.uid() = blocker_id);
drop policy if exists "blocks: bloquear" on public.user_blocks;
create policy "blocks: bloquear" on public.user_blocks for insert with check (auth.uid() = blocker_id);
drop policy if exists "blocks: desbloquear" on public.user_blocks;
create policy "blocks: desbloquear" on public.user_blocks for delete using (auth.uid() = blocker_id);
grant select, insert, delete on public.user_blocks to authenticated;
grant all on public.user_blocks to service_role;

-- ---------------------------------------------------------------------
-- Limite de envio (contra spam e flood)
-- ---------------------------------------------------------------------
create or replace function public.rate_limit_posts()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from posts where user_id = new.user_id and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'Calma, invocador: no máximo 5 posts a cada 10 minutos.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists posts_rate_limit on public.posts;
create trigger posts_rate_limit before insert on public.posts
  for each row execute function public.rate_limit_posts();

create or replace function public.rate_limit_comments()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from post_comments where user_id = new.user_id and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'Calma, invocador: no máximo 10 comentários por minuto.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists comments_rate_limit on public.post_comments;
create trigger comments_rate_limit before insert on public.post_comments
  for each row execute function public.rate_limit_comments();

-- mensagens privadas: ninguém envia DM para quem bloqueou ou foi bloqueado
drop policy if exists "dm: enviar para amigo" on public.private_messages;
create policy "dm: enviar para amigo" on public.private_messages
  for insert with check (
    auth.uid() = sender_id
    and public.are_friends(sender_id, recipient_id)
    and not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = sender_id and b.blocked_id = recipient_id)
         or (b.blocker_id = recipient_id and b.blocked_id = sender_id)
    )
  );

-- #####################################################################
-- 9. Painel de moderação (só para administradores)
--
-- * A tabela "admins" diz quem modera. Ninguém entra nela pelo site:
--   rode uma vez no SQL Editor, trocando pelo seu e-mail de login:
--     insert into public.admins (user_id)
--     select id from auth.users where email = 'SEU-EMAIL-AQUI'
--     on conflict do nothing;
-- * O painel /moderacao lista o que foi denunciado e deixa esconder,
--   restaurar, descartar as denúncias e banir ou desbanir alguém.
-- * Conta banida não posta, não comenta, não curte, não manda mensagem
--   e não entra na fila.
-- #####################################################################

create table if not exists public.admins (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
-- sem policies: o site só consulta pela função is_admin()
grant all on public.admins to service_role;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;
grant execute on function public.is_admin() to authenticated;

-- nome que o administrador usa ao responder tickets ("Meu nome é Vayne...")
alter table public.admins add column if not exists support_name text check (char_length(support_name) between 2 and 24);

create or replace function public.my_support_name()
returns text language sql stable security definer set search_path = public as $$
  select support_name from admins where user_id = auth.uid();
$$;
create or replace function public.set_support_name(p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from admins where user_id = auth.uid()) then raise exception 'Apenas a moderação pode fazer isso.'; end if;
  update admins set support_name = nullif(trim(p_name), '') where user_id = auth.uid();
end $$;
grant execute on function public.my_support_name() to authenticated;
grant execute on function public.set_support_name(text) to authenticated;

-- ---------------------------------------------------------------------
-- Banimento
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists banned_at timestamptz;

-- motivo e prazo ficam fora do perfil (que é público): só o próprio jogador e os admins leem
create table if not exists public.bans (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  reason     text not null check (char_length(reason) between 3 and 300),
  until      timestamptz,             -- null = permanente
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.bans enable row level security;
drop policy if exists "bans: o meu ou admin" on public.bans;
create policy "bans: o meu ou admin" on public.bans for select using (auth.uid() = user_id or public.is_admin());
grant select on public.bans to authenticated;
grant all on public.bans to service_role;

-- banimento ativo? se o prazo acabou, libera a conta na hora (sem precisar de tarefa agendada)
create or replace function public.ban_is_active(p_user uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare b bans%rowtype; flagged boolean;
begin
  select banned_at is not null into flagged from profiles where id = p_user;
  if not coalesce(flagged, false) then return false; end if;
  select * into b from bans where user_id = p_user;
  if found and b.until is not null and b.until <= now() then
    perform set_config('duoup.mod', '1', true);
    update profiles set banned_at = null where id = p_user;
    perform set_config('duoup.mod', '', true);
    delete from bans where user_id = p_user;
    return false;
  end if;
  return true;
end $$;
revoke execute on function public.ban_is_active(uuid) from public, anon;

-- o próprio jogador consulta a suspensão (a faixa "Sua conta está suspensa")
create or replace function public.my_ban_status()
returns jsonb language plpgsql security definer set search_path = public as $$
declare b bans%rowtype;
begin
  if auth.uid() is null or not ban_is_active(auth.uid()) then return null; end if;
  select * into b from bans where user_id = auth.uid();
  return jsonb_build_object(
    'banned_at', (select banned_at from profiles where id = auth.uid()),
    'reason', coalesce(b.reason, 'Violação das regras de conduta do DuoUp.'),
    'until', b.until
  );
end $$;
grant execute on function public.my_ban_status() to authenticated;

-- o jogador não consegue se desbanir editando o próprio perfil
create or replace function public.protect_banned_at()
returns trigger language plpgsql as $$
begin
  if auth.role() = 'authenticated' and coalesce(current_setting('duoup.mod', true), '') <> '1' then
    new.banned_at := old.banned_at;
  end if;
  return new;
end $$;
drop trigger if exists profiles_protect_banned on public.profiles;
create trigger profiles_protect_banned before update on public.profiles
  for each row execute function public.protect_banned_at();

-- barra conta banida em tudo que publica algo ou entra na fila
create or replace function public.block_banned_users()
returns trigger language plpgsql security definer set search_path = public as $$
declare author uuid;
begin
  if tg_table_name = 'private_messages' then
    author := new.sender_id;
  else
    author := new.user_id;
  end if;
  if ban_is_active(author) then
    raise exception 'Sua conta está suspensa pela moderação do DuoUp. Veja os detalhes no aviso do site ou abra um ticket em Suporte.' using errcode = 'P0001';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['posts','post_comments','post_likes','general_messages','message_reactions','private_messages','duo_queue'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_block_banned', t);
    execute format('create trigger %I before insert on public.%I for each row execute function public.block_banned_users()', t || '_block_banned', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Funções do painel
-- ---------------------------------------------------------------------
create or replace function public.mod_require_admin()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from admins where user_id = auth.uid()) then
    raise exception 'Apenas a moderação pode fazer isso.';
  end if;
end $$;

-- conteúdo denunciado, agrupado por post ou comentário, mais recente primeiro
create or replace function public.mod_reports()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare result jsonb;
begin
  perform mod_require_admin();
  select coalesce(jsonb_agg(item order by last_at desc), '[]'::jsonb) into result
  from (
    select max(r.created_at) as last_at, jsonb_build_object(
      'kind',       case when r.post_id is not null then 'post' else 'comment' end,
      'id',         coalesce(r.post_id, r.comment_id),
      'post_id',    coalesce(r.post_id, c.post_id),
      'body',       coalesce(p.body, c.body),
      'images',     coalesce(to_jsonb(p.images), '[]'::jsonb),
      'hidden',     coalesce(p.hidden, c.hidden),
      'created_at', coalesce(p.created_at, c.created_at),
      'author',     jsonb_build_object('id', a.id, 'nickname', a.nickname, 'avatar_url', a.avatar_url, 'profile_icon_id', a.profile_icon_id, 'riot_verified', a.riot_verified, 'banned', a.banned_at is not null),
      'count',      count(*),
      'reasons',    jsonb_agg(distinct r.reason),
      'details',    coalesce(jsonb_agg(r.details) filter (where r.details is not null), '[]'::jsonb),
      'last_at',    max(r.created_at)
    ) as item
    from content_reports r
    left join posts p         on p.id = r.post_id
    left join post_comments c on c.id = r.comment_id
    join profiles a           on a.id = coalesce(p.user_id, c.user_id)
    group by r.post_id, r.comment_id, c.post_id, p.body, c.body, p.images, p.hidden, c.hidden,
             p.created_at, c.created_at, a.id, a.nickname, a.avatar_url, a.profile_icon_id, a.riot_verified, a.banned_at
  ) s;
  return result;
end $$;

-- contas banidas, para poder desbanir
create or replace function public.mod_banned_users()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform mod_require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'nickname', p.nickname, 'avatar_url', p.avatar_url, 'profile_icon_id', p.profile_icon_id,
      'riot_verified', p.riot_verified, 'banned_at', p.banned_at, 'reason', b.reason, 'until', b.until
    ) order by p.banned_at desc)
    from profiles p left join bans b on b.user_id = p.id
    where p.banned_at is not null and (b.until is null or b.until > now())
  ), '[]'::jsonb);
end $$;

-- avisa quem denunciou que o conteúdo foi removido (uma vez por pessoa e por post)
-- (a notificação "report_resolved" existe a partir da seção 12; antes dela, não faz nada)
create or replace function public.mod_notify_reporters(p_kind text, p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare target_post bigint;
begin
  if to_regclass('public.notifications') is null then return; end if;
  target_post := case when p_kind = 'post' then p_id else (select post_id from post_comments where id = p_id) end;
  insert into notifications (user_id, kind, actor_id, post_id)
  select distinct r.reporter_id, 'report_resolved', auth.uid(), target_post
  from content_reports r
  where ((p_kind = 'post' and r.post_id = p_id) or (p_kind = 'comment' and r.comment_id = p_id))
    and not exists (
      select 1 from notifications n
      where n.user_id = r.reporter_id and n.kind = 'report_resolved' and n.post_id is not distinct from target_post
    );
exception when check_violation then
  return; -- seção 12 ainda não rodada: o tipo de notificação não existe
end $$;
revoke execute on function public.mod_notify_reporters(text, bigint) from public, anon, authenticated;

-- esconde ou restaura um post ou comentário; ao esconder, avisa quem denunciou
create or replace function public.mod_set_hidden(p_kind text, p_id bigint, p_hidden boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform mod_require_admin();
  if p_kind = 'post' then
    update posts set hidden = p_hidden where id = p_id;
  elsif p_kind = 'comment' then
    update post_comments set hidden = p_hidden where id = p_id;
  else
    raise exception 'Tipo inválido.';
  end if;
  if p_hidden then perform mod_notify_reporters(p_kind, p_id); end if;
end $$;

-- descarta as denúncias de um conteúdo (tira ele da lista)
create or replace function public.mod_dismiss_reports(p_kind text, p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform mod_require_admin();
  if (p_kind = 'post' and exists (select 1 from posts where id = p_id and hidden))
     or (p_kind = 'comment' and exists (select 1 from post_comments where id = p_id and hidden)) then
    perform mod_notify_reporters(p_kind, p_id);
  end if;
  if p_kind = 'post' then
    delete from content_reports where post_id = p_id;
  else
    delete from content_reports where comment_id = p_id;
  end if;
end $$;

-- bane (com motivo e prazo em dias; null = permanente) ou revoga; avisa o jogador e tira da fila
drop function if exists public.mod_set_banned(uuid, boolean);
create or replace function public.mod_set_banned(p_user uuid, p_banned boolean, p_reason text default null, p_days int default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform mod_require_admin();
  if p_user = auth.uid() then raise exception 'Você não pode banir a própria conta.'; end if;
  if p_banned and char_length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Escreva o motivo do banimento.'; end if;
  if p_days is not null and p_days not between 1 and 365 then raise exception 'Prazo inválido.'; end if;

  perform set_config('duoup.mod', '1', true);
  update profiles set banned_at = case when p_banned then now() else null end where id = p_user;
  perform set_config('duoup.mod', '', true);

  if p_banned then
    insert into bans (user_id, reason, until, created_by)
    values (p_user, left(trim(p_reason), 300), case when p_days is null then null else now() + make_interval(days => p_days) end, auth.uid())
    on conflict (user_id) do update set reason = excluded.reason, until = excluded.until, created_by = excluded.created_by, created_at = now();
    delete from duo_queue where user_id = p_user and status = 'searching';
  else
    delete from bans where user_id = p_user;
  end if;

  -- aviso no sino (os tipos existem a partir da seção 12)
  begin
    insert into notifications (user_id, kind, actor_id)
    values (p_user, case when p_banned then 'account_banned' else 'account_unbanned' end, auth.uid());
  exception when others then null;
  end;
end $$;

revoke execute on function public.mod_require_admin() from public, anon;
grant execute on function public.mod_require_admin()                    to authenticated;
grant execute on function public.mod_reports()                          to authenticated;
grant execute on function public.mod_banned_users()                     to authenticated;
grant execute on function public.mod_set_hidden(text, bigint, boolean)  to authenticated;
grant execute on function public.mod_dismiss_reports(text, bigint)      to authenticated;
grant execute on function public.mod_set_banned(uuid, boolean, text, int) to authenticated;

-- #####################################################################
-- 10. Notificações, histórico de duos e estatísticas da fila
--
-- * Notificações: o próprio banco cria (gatilhos) quando alguém curte ou
--   comenta seu post, pede amizade, aceita seu pedido ou quando um duo
--   seu é formado. O sino do site lê e marca como lidas.
-- * Histórico: my_duo_history() devolve os duos aceitos com a avaliação
--   que você deu.
-- * Estatísticas: queue_stats() mostra quantos estão na fila por modo
--   e quantos duos saíram nas últimas 24 horas e 7 dias.
-- #####################################################################

create table if not exists public.notifications (
  id         bigint generated always as identity primary key,
  user_id    uuid   not null references public.profiles (id) on delete cascade,
  kind       text   not null check (kind in ('like', 'comment', 'friend_request', 'friend_accepted', 'duo_formed')),
  actor_id   uuid   references public.profiles (id) on delete cascade,
  post_id    bigint references public.posts (id) on delete cascade,
  match_id   bigint references public.duo_matches (id) on delete cascade,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;
drop policy if exists "notifications: ver as minhas" on public.notifications;
create policy "notifications: ver as minhas" on public.notifications for select using (auth.uid() = user_id);
drop policy if exists "notifications: apagar as minhas" on public.notifications;
create policy "notifications: apagar as minhas" on public.notifications for delete using (auth.uid() = user_id);
grant select, delete on public.notifications to authenticated;
grant all on public.notifications to service_role;

-- cria a notificação, menos para si mesmo ou entre quem se bloqueou
create or replace function public.notify(p_user uuid, p_kind text, p_actor uuid, p_post bigint default null, p_match bigint default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null or p_user = p_actor then return; end if;
  if exists (
    select 1 from user_blocks b
    where (b.blocker_id = p_user and b.blocked_id = p_actor) or (b.blocker_id = p_actor and b.blocked_id = p_user)
  ) then return; end if;
  -- curtir, descurtir e curtir de novo não gera duas notificações
  if p_kind = 'like' and exists (
    select 1 from notifications where user_id = p_user and kind = 'like' and actor_id = p_actor and post_id = p_post
  ) then return; end if;
  insert into notifications (user_id, kind, actor_id, post_id, match_id) values (p_user, p_kind, p_actor, p_post, p_match);
end $$;
revoke execute on function public.notify(uuid, text, uuid, bigint, bigint) from public, anon, authenticated;

create or replace function public.notify_on_like()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform notify((select user_id from posts where id = new.post_id), 'like', new.user_id, new.post_id);
  return new;
end $$;
drop trigger if exists post_likes_notify on public.post_likes;
create trigger post_likes_notify after insert on public.post_likes
  for each row execute function public.notify_on_like();

create or replace function public.notify_on_comment()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform notify((select user_id from posts where id = new.post_id), 'comment', new.user_id, new.post_id);
  return new;
end $$;
drop trigger if exists post_comments_notify on public.post_comments;
create trigger post_comments_notify after insert on public.post_comments
  for each row execute function public.notify_on_comment();

create or replace function public.notify_on_friendship()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform notify(new.addressee_id, 'friend_request', new.requester_id);
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
    perform notify(new.requester_id, 'friend_accepted', new.addressee_id);
  end if;
  return new;
end $$;
drop trigger if exists friendships_notify on public.friendships;
create trigger friendships_notify after insert or update on public.friendships
  for each row execute function public.notify_on_friendship();

create or replace function public.notify_on_duo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.status <> 'accepted' and new.status = 'accepted' then
    perform notify(new.player_a, 'duo_formed', new.player_b, null, new.id);
    perform notify(new.player_b, 'duo_formed', new.player_a, null, new.id);
  end if;
  return new;
end $$;
drop trigger if exists duo_matches_notify on public.duo_matches;
create trigger duo_matches_notify after update on public.duo_matches
  for each row execute function public.notify_on_duo();

-- marca tudo como lido
create or replace function public.mark_notifications_read()
returns void language sql security definer set search_path = public as $$
  update notifications set read_at = now() where user_id = auth.uid() and read_at is null;
$$;
grant execute on function public.mark_notifications_read() to authenticated;

-- notificações chegam na hora pelo Realtime
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Histórico de duos
-- ---------------------------------------------------------------------
create or replace function public.my_duo_history(p_limit int default 20)
returns table (match_id bigint, partner_id uuid, queue_type text, matched_at timestamptz, played boolean, review_type text)
language sql stable security definer set search_path = public as $$
  select m.id,
         case when m.player_a = auth.uid() then m.player_b else m.player_a end,
         m.queue_type,
         m.created_at,
         r.played,
         r.type
  from duo_matches m
  left join match_reviews r on r.match_id = m.id and r.reviewer_id = auth.uid()
  where m.status = 'accepted' and auth.uid() in (m.player_a, m.player_b)
  order by m.created_at desc
  limit least(greatest(p_limit, 1), 50);
$$;
grant execute on function public.my_duo_history(int) to authenticated;

-- ---------------------------------------------------------------------
-- Estatísticas da fila
-- ---------------------------------------------------------------------
-- quanto cada jogador esperou até aparecer uma proposta de duo
-- (gravado por gatilho quando a fila troca de 'searching' para 'matched')
create table if not exists public.queue_waits (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  queue_type  text not null,
  waited_secs int  not null check (waited_secs >= 0),
  created_at  timestamptz not null default now()
);
create index if not exists queue_waits_recent_idx on public.queue_waits (created_at desc);
alter table public.queue_waits enable row level security;
-- sem policies: só o gatilho grava e só queue_stats() lê
grant all on public.queue_waits to service_role;

create or replace function public.record_queue_wait()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'searching' and new.status = 'matched' then
    insert into queue_waits (user_id, queue_type, waited_secs)
    values (new.user_id, new.queue_type, greatest(0, extract(epoch from now() - old.joined_at))::int);
  end if;
  return new;
end $$;
drop trigger if exists duo_queue_record_wait on public.duo_queue;
create trigger duo_queue_record_wait after update on public.duo_queue
  for each row execute function public.record_queue_wait();

-- wait: mediana da espera nos últimos 7 dias, por modo (só com 3 ou mais amostras)
create or replace function public.queue_stats()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'in_queue', coalesce((
      select jsonb_object_agg(queue_type, n)
      from (select queue_type, count(*) as n from duo_queue where status = 'searching' group by queue_type) q
    ), '{}'::jsonb),
    'duos_24h', (select count(*) from duo_matches where status = 'accepted' and created_at > now() - interval '24 hours'),
    'duos_7d',  (select count(*) from duo_matches where status = 'accepted' and created_at > now() - interval '7 days'),
    'my_duos',  (select count(*) from duo_matches where status = 'accepted' and auth.uid() in (player_a, player_b)),
    'wait', coalesce((
      select jsonb_object_agg(queue_type, secs)
      from (
        select queue_type, round(percentile_cont(0.5) within group (order by waited_secs))::int as secs
        from queue_waits
        where created_at > now() - interval '7 days'
        group by queue_type
        having count(*) >= 3
      ) w
    ), '{}'::jsonb),
    'wait_all', (
      select round(percentile_cont(0.5) within group (order by waited_secs))::int
      from queue_waits
      where created_at > now() - interval '7 days'
      having count(*) >= 3
    )
  );
$$;
grant execute on function public.queue_stats() to authenticated;

-- #####################################################################
-- 11. Mensagens privadas lidas e não lidas
--
-- * read_at fica vazio até quem recebeu abrir a conversa.
-- * unread_dm_counts() diz quantas mensagens não lidas cada amigo mandou
--   (aparece no botão "Amigos e Chat", na lista e na aba do navegador).
-- * mark_dm_read(amigo) marca a conversa como lida.
-- #####################################################################

alter table public.private_messages add column if not exists read_at timestamptz;
create index if not exists private_messages_unread_idx
  on public.private_messages (recipient_id, sender_id) where read_at is null;

create or replace function public.unread_dm_counts()
returns table (sender_id uuid, unread int)
language sql stable security definer set search_path = public as $$
  select m.sender_id, count(*)::int
  from private_messages m
  where m.recipient_id = auth.uid() and m.read_at is null
    and not exists (
      select 1 from user_blocks b where b.blocker_id = auth.uid() and b.blocked_id = m.sender_id
    )
  group by m.sender_id;
$$;
grant execute on function public.unread_dm_counts() to authenticated;

create or replace function public.mark_dm_read(p_friend uuid)
returns void language sql security definer set search_path = public as $$
  update private_messages set read_at = now()
  where recipient_id = auth.uid() and sender_id = p_friend and read_at is null;
$$;
grant execute on function public.mark_dm_read(uuid) to authenticated;

-- #####################################################################
-- 12. Suporte: tickets de denúncia e de ajuda
--
-- * O jogador abre um ticket (denunciar jogador, problema no site, conta
--   ou banimento, outro) e conversa com o suporte até resolver.
-- * Os administradores (tabela admins) veem todos, respondem e mudam o
--   status. Cada resposta e cada mudança de status vira notificação.
-- * Prints vão para o bucket privado "ticket-images": só o dono do ticket
--   e os administradores conseguem abrir.
-- * Quando a moderação esconde um post ou comentário denunciado, quem
--   denunciou recebe uma notificação.
-- #####################################################################

create table if not exists public.tickets (
  id              bigint generated always as identity primary key,
  user_id         uuid   not null references public.profiles (id) on delete cascade,
  category        text   not null check (category in ('jogador', 'bug', 'conta', 'outro')),
  subject         text   not null check (char_length(subject) between 3 and 120),
  status          text   not null default 'aberto' check (status in ('aberto', 'em_analise', 'resolvido', 'fechado')),
  target_user_id  uuid   references public.profiles (id) on delete set null,
  reason          text   check (reason in ('ofensa', 'racismo', 'assedio', 'ameaca', 'trapaca', 'afk', 'golpe', 'outro')),
  page_url        text   check (char_length(page_url) <= 500),
  sentry_event_id text   check (char_length(sentry_event_id) <= 64),
  unread_by_user  boolean not null default false,
  unread_by_staff boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists tickets_user_idx   on public.tickets (user_id, updated_at desc);
create index if not exists tickets_status_idx on public.tickets (status, updated_at desc);

create table if not exists public.ticket_messages (
  id         bigint generated always as identity primary key,
  ticket_id  bigint not null references public.tickets (id) on delete cascade,
  author_id  uuid   references public.profiles (id) on delete set null,
  is_staff   boolean not null default false,
  body       text   not null check (char_length(body) between 1 and 2000),
  image_path text   check (char_length(image_path) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists ticket_messages_ticket_idx on public.ticket_messages (ticket_id, created_at);
-- nome de atendente mostrado ao jogador ("Vayne · Suporte DuoUp")
alter table public.ticket_messages add column if not exists staff_name text check (char_length(staff_name) <= 24);

alter table public.tickets enable row level security;
alter table public.ticket_messages enable row level security;

drop policy if exists "tickets: dono ou admin" on public.tickets;
create policy "tickets: dono ou admin" on public.tickets for select
  using (auth.uid() = user_id or public.is_admin());
drop policy if exists "ticket messages: dono ou admin" on public.ticket_messages;
create policy "ticket messages: dono ou admin" on public.ticket_messages for select
  using (exists (select 1 from public.tickets t where t.id = ticket_id and (t.user_id = auth.uid() or public.is_admin())));
-- escrever só pelas funções abaixo
grant select on public.tickets, public.ticket_messages to authenticated;
grant all on public.tickets, public.ticket_messages to service_role;

-- prints dos tickets: bucket privado, cada um na pasta do próprio id
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ticket-images', 'ticket-images', false, 5242880, array['image/webp','image/jpeg','image/png','image/gif'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "ticket-images: enviar na minha pasta" on storage.objects;
create policy "ticket-images: enviar na minha pasta" on storage.objects for insert to authenticated
  with check (bucket_id = 'ticket-images' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "ticket-images: dono ou admin" on storage.objects;
create policy "ticket-images: dono ou admin" on storage.objects for select to authenticated
  using (bucket_id = 'ticket-images' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- notificações de ticket e de denúncia analisada
alter table public.notifications add column if not exists ticket_id bigint references public.tickets (id) on delete cascade;
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('like', 'comment', 'friend_request', 'friend_accepted', 'duo_formed', 'ticket_reply', 'ticket_status', 'report_resolved',
                  'ticket_new', 'ticket_player_reply', 'account_banned', 'account_unbanned'));

-- avisa todos os administradores (menos quem fez a ação) sobre um ticket
create or replace function public.notify_staff(p_kind text, p_actor uuid, p_ticket bigint)
returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, kind, actor_id, ticket_id)
  select a.user_id, p_kind, p_actor, p_ticket from admins a where a.user_id <> p_actor;
$$;
revoke execute on function public.notify_staff(text, uuid, bigint) from public, anon, authenticated;

-- o caminho do print precisa estar na pasta de quem envia
create or replace function public.ticket_check_image(p_image text)
returns text language plpgsql stable as $$
begin
  p_image := nullif(trim(p_image), '');
  if p_image is not null and split_part(p_image, '/', 1) <> auth.uid()::text then
    raise exception 'Print inválido.';
  end if;
  return p_image;
end $$;

-- abre um ticket com a primeira mensagem
create or replace function public.create_ticket(
  p_category text, p_subject text, p_body text,
  p_target uuid default null, p_reason text default null,
  p_image text default null, p_page_url text default null, p_sentry_event text default null
) returns bigint language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); new_id bigint;
begin
  if uid is null then raise exception 'Entre na sua conta para abrir um ticket.'; end if;
  if (select count(*) from tickets where user_id = uid and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Você abriu muitos tickets na última hora. Responda nos que já estão abertos ou tente mais tarde.' using errcode = 'P0001';
  end if;
  if p_category = 'jogador' then
    if p_target is null or p_reason is null then raise exception 'Escolha o jogador e o motivo da denúncia.'; end if;
    if p_target = uid then raise exception 'Você não pode denunciar a própria conta.'; end if;
  else
    p_target := null; p_reason := null;
  end if;
  if char_length(trim(coalesce(p_body, ''))) < 10 then raise exception 'Conte um pouco mais do que aconteceu (pelo menos 10 caracteres).'; end if;

  insert into tickets (user_id, category, subject, target_user_id, reason, page_url, sentry_event_id)
  values (uid, p_category, left(trim(p_subject), 120), p_target, p_reason, left(p_page_url, 500), left(p_sentry_event, 64))
  returning id into new_id;
  insert into ticket_messages (ticket_id, author_id, is_staff, body, image_path)
  values (new_id, uid, false, left(trim(p_body), 2000), ticket_check_image(p_image));
  perform notify_staff('ticket_new', uid, new_id);
  return new_id;
end $$;

-- responde num ticket (jogador ou suporte)
create or replace function public.reply_ticket(p_ticket bigint, p_body text, p_image text default null)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t tickets%rowtype; staff boolean := public.is_admin();
begin
  select * into t from tickets where id = p_ticket;
  if not found or (t.user_id <> uid and not staff) then raise exception 'Ticket não encontrado.'; end if;
  if t.status = 'fechado' then raise exception 'Este ticket está fechado. Abra um novo se precisar.'; end if;
  if char_length(trim(coalesce(p_body, ''))) = 0 then raise exception 'Escreva uma mensagem.'; end if;

  -- o suporte responde como suporte mesmo nos próprios tickets só se não for o dono
  staff := staff and t.user_id <> uid;
  insert into ticket_messages (ticket_id, author_id, is_staff, body, image_path, staff_name)
  values (t.id, uid, staff, left(trim(p_body), 2000), ticket_check_image(p_image),
          case when staff then (select support_name from admins where user_id = uid) end);

  if staff then
    update tickets set
      unread_by_user = true, unread_by_staff = false, updated_at = now(),
      status = case when status = 'aberto' then 'em_analise' else status end
    where id = t.id;
    insert into notifications (user_id, kind, actor_id, ticket_id) values (t.user_id, 'ticket_reply', uid, t.id);
  else
    -- o jogador respondeu: volta para a fila do suporte (e reabre se estava resolvido)
    update tickets set
      unread_by_staff = true, updated_at = now(),
      status = case when status = 'resolvido' then 'aberto' else status end
    where id = t.id;
    perform notify_staff('ticket_player_reply', uid, t.id);
  end if;
end $$;

-- o suporte muda o status; o jogador recebe notificação
create or replace function public.set_ticket_status(p_ticket bigint, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare t tickets%rowtype;
begin
  perform mod_require_admin();
  if p_status not in ('aberto', 'em_analise', 'resolvido', 'fechado') then raise exception 'Status inválido.'; end if;
  select * into t from tickets where id = p_ticket;
  if not found then raise exception 'Ticket não encontrado.'; end if;
  if t.status = p_status then return; end if;
  update tickets set status = p_status, updated_at = now(), unread_by_user = true, unread_by_staff = false where id = t.id;
  insert into notifications (user_id, kind, actor_id, ticket_id) values (t.user_id, 'ticket_status', auth.uid(), t.id);
end $$;

-- o jogador fecha o próprio ticket (já resolveu sozinho)
create or replace function public.close_my_ticket(p_ticket bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  update tickets set status = 'fechado', updated_at = now(), unread_by_staff = false
  where id = p_ticket and user_id = auth.uid();
end $$;

-- marca como lido para quem está olhando
create or replace function public.mark_ticket_read(p_ticket bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  update tickets set unread_by_user = false where id = p_ticket and user_id = auth.uid() and unread_by_user;
  if public.is_admin() then
    update tickets set unread_by_staff = false where id = p_ticket and user_id <> auth.uid() and unread_by_staff;
  end if;
end $$;

revoke execute on function public.ticket_check_image(text) from public, anon;
grant execute on function public.ticket_check_image(text) to authenticated;
grant execute on function public.create_ticket(text, text, text, uuid, text, text, text, text) to authenticated;
grant execute on function public.reply_ticket(bigint, text, text) to authenticated;
grant execute on function public.set_ticket_status(bigint, text) to authenticated;
grant execute on function public.close_my_ticket(bigint) to authenticated;
grant execute on function public.mark_ticket_read(bigint) to authenticated;

-- tickets em tempo real (resposta chega na hora)
do $$
declare t text;
begin
  foreach t in array array['tickets', 'ticket_messages'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- #####################################################################
-- 13. Banimento barra todas as ações
--
-- A seção 9 já impede a conta banida de postar, comentar, curtir, mandar
-- mensagem e entrar na fila. Aqui fecha o resto: pedir ou aceitar
-- amizade, avaliar jogador ou duo, denunciar, editar o perfil e aceitar
-- uma proposta de duo que já estava aberta.
-- Continua liberado: ler o site, abrir e responder tickets de suporte
-- (para contestar o banimento), bloquear jogadores, marcar notificações e
-- mensagens como lidas, apagar o próprio conteúdo e excluir a conta.
-- A checagem usa quem está logado (auth.uid()), então vale também quando
-- a ação passa por uma função do banco.
-- #####################################################################

-- banimento ativo, sem efeito colateral (não libera banimento vencido aqui,
-- porque isso atualizaria o perfil de dentro de um gatilho do próprio perfil)
create or replace function public.ban_active_readonly(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles p
    where p.id = p_user and p.banned_at is not null
      and not exists (select 1 from bans b where b.user_id = p.id and b.until is not null and b.until <= now())
  );
$$;
revoke execute on function public.ban_active_readonly(uuid) from public, anon, authenticated;

create or replace function public.block_banned_actor()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- só ações do próprio jogador; service_role (Edge Function) e ações da moderação passam
  if auth.uid() is null or auth.role() <> 'authenticated' then return coalesce(new, old); end if;
  if coalesce(current_setting('duoup.mod', true), '') = '1' then return coalesce(new, old); end if;
  if public.ban_active_readonly(auth.uid()) then
    raise exception 'Sua conta está suspensa pela moderação do DuoUp. Veja os detalhes no aviso do site ou abra um ticket em Suporte.' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end $$;

do $$
declare
  item text[];
  targets text[][] := array[
    array['friendships',      'insert or update'],
    array['profile_feedback', 'insert or update'],
    array['match_reviews',    'insert or update'],
    array['content_reports',  'insert'],
    array['profiles',         'update'],
    array['duo_matches',      'update']
  ];
begin
  foreach item slice 1 in array targets loop
    execute format('drop trigger if exists %I on public.%I', item[1] || '_block_banned_actor', item[1]);
    execute format('create trigger %I before %s on public.%I for each row execute function public.block_banned_actor()',
                   item[1] || '_block_banned_actor', item[2], item[1]);
  end loop;
end $$;

-- ao banir, a proposta de duo que estava aberta é recusada na hora (o outro volta para a fila)
create or replace function public.decline_open_match_on_ban()
returns trigger language plpgsql security definer set search_path = public as $$
declare m duo_matches%rowtype;
begin
  if old.banned_at is null and new.banned_at is not null then
    for m in select * from duo_matches where status = 'proposed' and new.id in (player_a, player_b) loop
      update duo_matches set status = 'declined' where id = m.id;
      -- o outro jogador volta a procurar, como numa recusa normal
      update duo_queue set status = 'searching', match_id = null
      where match_id = m.id and user_id <> new.id;
    end loop;
    delete from duo_queue where user_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists profiles_decline_on_ban on public.profiles;
create trigger profiles_decline_on_ban after update of banned_at on public.profiles
  for each row execute function public.decline_open_match_on_ban();

-- #####################################################################
-- 14. Denúncia de mensagens do chat geral
--
-- * As denúncias do Feed (post e comentário) passam a valer também para
--   mensagens do chat geral ('message'). 3 denúncias escondem a mensagem.
-- * A moderação vê as mensagens denunciadas no mesmo painel e pode
--   esconder, restaurar ou descartar.
-- * Redefine report_content, mod_reports, mod_notify_reporters,
--   mod_set_hidden e mod_dismiss_reports (seção 9).
-- #####################################################################

alter table public.general_messages add column if not exists hidden boolean not null default false;

-- mensagem escondida continua visível só para o autor
drop policy if exists "general: leitura pública" on public.general_messages;
create policy "general: leitura pública" on public.general_messages
  for select using (not hidden or auth.uid() = user_id);

alter table public.content_reports add column if not exists message_id bigint references public.general_messages (id) on delete cascade;
alter table public.content_reports drop constraint if exists content_reports_check;
alter table public.content_reports drop constraint if exists content_reports_one_target;
alter table public.content_reports add constraint content_reports_one_target
  check (num_nonnulls(post_id, comment_id, message_id) = 1);
create unique index if not exists content_reports_message_uq on public.content_reports (reporter_id, message_id) where message_id is not null;

create or replace function public.report_content(p_kind text, p_id bigint, p_reason text, p_details text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid    uuid := auth.uid();
  author uuid;
  total  int;
begin
  if uid is null then raise exception 'Entre na sua conta para denunciar.'; end if;

  if p_kind = 'post' then
    select user_id into author from posts where id = p_id;
  elsif p_kind = 'comment' then
    select user_id into author from post_comments where id = p_id;
  elsif p_kind = 'message' then
    select user_id into author from general_messages where id = p_id;
  else
    raise exception 'Tipo inválido.';
  end if;
  if author is null then raise exception 'Este conteúdo não existe mais.'; end if;
  if author = uid then raise exception 'Você não pode denunciar o próprio conteúdo.'; end if;

  insert into content_reports (reporter_id, post_id, comment_id, message_id, reason, details)
  values (uid,
          case when p_kind = 'post' then p_id end,
          case when p_kind = 'comment' then p_id end,
          case when p_kind = 'message' then p_id end,
          p_reason, nullif(trim(p_details), ''))
  on conflict do nothing;

  if p_kind = 'post' then
    select count(*) into total from content_reports where post_id = p_id;
    if total >= 3 then update posts set hidden = true where id = p_id; end if;
  elsif p_kind = 'comment' then
    select count(*) into total from content_reports where comment_id = p_id;
    if total >= 3 then update post_comments set hidden = true where id = p_id; end if;
  else
    select count(*) into total from content_reports where message_id = p_id;
    if total >= 3 then update general_messages set hidden = true where id = p_id; end if;
  end if;
end $$;
grant execute on function public.report_content(text, bigint, text, text) to authenticated;

create or replace function public.mod_reports()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare result jsonb;
begin
  perform mod_require_admin();
  select coalesce(jsonb_agg(item order by last_at desc), '[]'::jsonb) into result
  from (
    select max(r.created_at) as last_at, jsonb_build_object(
      'kind',       case when r.post_id is not null then 'post' when r.comment_id is not null then 'comment' else 'message' end,
      'id',         coalesce(r.post_id, r.comment_id, r.message_id),
      'post_id',    coalesce(r.post_id, c.post_id),
      'body',       coalesce(p.body, c.body, g.text),
      'images',     coalesce(to_jsonb(p.images), '[]'::jsonb),
      'hidden',     coalesce(p.hidden, c.hidden, g.hidden),
      'created_at', coalesce(p.created_at, c.created_at, g.created_at),
      'author',     jsonb_build_object('id', a.id, 'nickname', a.nickname, 'avatar_url', a.avatar_url, 'profile_icon_id', a.profile_icon_id, 'riot_verified', a.riot_verified, 'banned', a.banned_at is not null),
      'count',      count(*),
      'reasons',    jsonb_agg(distinct r.reason),
      'details',    coalesce(jsonb_agg(r.details) filter (where r.details is not null), '[]'::jsonb),
      'last_at',    max(r.created_at)
    ) as item
    from content_reports r
    left join posts p            on p.id = r.post_id
    left join post_comments c    on c.id = r.comment_id
    left join general_messages g on g.id = r.message_id
    join profiles a              on a.id = coalesce(p.user_id, c.user_id, g.user_id)
    group by r.post_id, r.comment_id, r.message_id, c.post_id, p.body, c.body, g.text, p.images, p.hidden, c.hidden, g.hidden,
             p.created_at, c.created_at, g.created_at, a.id, a.nickname, a.avatar_url, a.profile_icon_id, a.riot_verified, a.banned_at
  ) s;
  return result;
end $$;

create or replace function public.mod_notify_reporters(p_kind text, p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare target_post bigint;
begin
  if to_regclass('public.notifications') is null then return; end if;
  target_post := case when p_kind = 'post' then p_id
                      when p_kind = 'comment' then (select post_id from post_comments where id = p_id) end;
  insert into notifications (user_id, kind, actor_id, post_id)
  select distinct r.reporter_id, 'report_resolved', auth.uid(), target_post
  from content_reports r
  where ((p_kind = 'post' and r.post_id = p_id) or (p_kind = 'comment' and r.comment_id = p_id) or (p_kind = 'message' and r.message_id = p_id))
    and (target_post is null or not exists (
      select 1 from notifications n
      where n.user_id = r.reporter_id and n.kind = 'report_resolved' and n.post_id = target_post
    ));
exception when check_violation then
  return;
end $$;
revoke execute on function public.mod_notify_reporters(text, bigint) from public, anon, authenticated;

create or replace function public.mod_set_hidden(p_kind text, p_id bigint, p_hidden boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform mod_require_admin();
  if p_kind = 'post' then
    update posts set hidden = p_hidden where id = p_id;
  elsif p_kind = 'comment' then
    update post_comments set hidden = p_hidden where id = p_id;
  elsif p_kind = 'message' then
    update general_messages set hidden = p_hidden where id = p_id;
  else
    raise exception 'Tipo inválido.';
  end if;
  if p_hidden then perform mod_notify_reporters(p_kind, p_id); end if;
end $$;

create or replace function public.mod_dismiss_reports(p_kind text, p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform mod_require_admin();
  if (p_kind = 'post' and exists (select 1 from posts where id = p_id and hidden))
     or (p_kind = 'comment' and exists (select 1 from post_comments where id = p_id and hidden))
     or (p_kind = 'message' and exists (select 1 from general_messages where id = p_id and hidden)) then
    perform mod_notify_reporters(p_kind, p_id);
  end if;
  if p_kind = 'post' then
    delete from content_reports where post_id = p_id;
  elsif p_kind = 'comment' then
    delete from content_reports where comment_id = p_id;
  else
    delete from content_reports where message_id = p_id;
  end if;
end $$;

grant execute on function public.mod_reports()                         to authenticated;
grant execute on function public.mod_set_hidden(text, bigint, boolean) to authenticated;
grant execute on function public.mod_dismiss_reports(text, bigint)     to authenticated;
