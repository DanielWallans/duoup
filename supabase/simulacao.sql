-- #####################################################################
-- DuoUp - SIMULAÇÃO DA FILA (só para testes, NÃO usar em produção)
--
-- Cria jogadores-robô (perfis falsos com conta Riot "vinculada") para
-- testar a fila, o "Duo encontrado", o aceitar/recusar e a avaliação
-- depois do duo, sem precisar de outra pessoa.
--
-- Tudo fica no esquema "dev", que o site NÃO enxerga: as funções só
-- podem ser chamadas aqui pelo SQL Editor.
--
-- PASSO 1: rode este arquivo inteiro uma vez (cria as funções).
-- PASSO 2: use os comandos do ROTEIRO, no fim do arquivo, um por vez.
-- Antes de colocar o site no ar: rode  select dev.cleanup();
--   e depois  drop schema dev cascade;
-- #####################################################################

create schema if not exists dev;
revoke all on schema dev from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Cria um jogador-robô e devolve o id dele
--   nick       : nome no DuoUp
--   tier/rank  : elo Solo/Duo, ex.: 'GOLD', 'III' (o Flex fica igual)
--   role1/2    : rotas principais ('Top','Jungle','Mid','ADC','Support')
--   form       : últimas partidas, ex.: 'LLW' (L = derrota, W = vitória)
-- ---------------------------------------------------------------------
-- versões antigas (que recebiam o id do robô) saem; agora tudo usa o NOME do robô
drop function if exists dev.bot_join(uuid, text, text, text, text);
drop function if exists dev.bot_respond(uuid, boolean);
drop function if exists dev.age_last_duo(uuid);
drop function if exists dev.create_bot(text, text, text, text, text, text);

-- acha o robô pelo nome
create or replace function dev.bot_id(nick text)
returns uuid language sql stable security definer set search_path = public as $$
  select id from profiles where nickname = nick and riot_tag_line = 'BOT' limit 1;
$$;

create or replace function dev.create_bot(
  nick text, tier text default 'GOLD', rank text default 'III',
  role1 text default 'Support', role2 text default null, form text default 'LLWLW'
) returns text language plpgsql security definer set search_path = public, auth as $$
declare
  bot uuid := gen_random_uuid();
  results jsonb;
  streak int := 0;
  i int;
begin
  -- se já existe um robô com esse nome, recria do zero
  delete from auth.users where id = dev.bot_id(nick);

  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values (bot, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          'bot-' || bot || '@duoup.test', '', now(),
          '{"provider":"email","providers":["email"]}', jsonb_build_object('nickname', nick, 'is_bot', true), now(), now());

  -- sequência atual a partir do começo da string (a partida mais recente vem primeiro)
  select jsonb_agg(substr(form, g, 1) order by g) into results from generate_series(1, length(form)) g;
  for i in 1..length(form) loop
    exit when substr(form, i, 1) <> substr(form, 1, 1);
    streak := streak + 1;
  end loop;

  -- o trigger handle_new_user já criou o perfil; aqui completamos como se a Riot tivesse sincronizado
  update profiles set
    nickname = nick,
    bio = 'Jogador-robô de teste do DuoUp.',
    role_primary = role1,
    role_secondary = role2,
    riot_verified = true,
    riot_puuid = 'bot-' || bot,
    riot_game_name = nick,
    riot_tag_line = 'BOT',
    riot_platform = 'br1',
    profile_icon_id = 4000 + (floor(random() * 600))::int,
    summoner_level = 30 + (floor(random() * 400))::int,
    rank_solo = jsonb_build_object('tier', tier, 'rank', rank, 'lp', (floor(random() * 100))::int, 'wins', 40, 'losses', 38),
    rank_flex = jsonb_build_object('tier', tier, 'rank', rank, 'lp', (floor(random() * 100))::int, 'wins', 12, 'losses', 10),
    top_mastery = '[]'::jsonb,
    recent_form = jsonb_build_object('results', results, 'streak', streak, 'streakType', substr(form, 1, 1)),
    riot_synced_at = now()
  where id = bot;

  return 'Robô "' || nick || '" criado: ' || tier || ' ' || rank || ', ' || role1 || ', últimas partidas ' || form;
end $$;

-- o robô entra na fila (e já tenta formar duo com quem estiver lá)
create or replace function dev.bot_join(
  nick text, queue text default 'solo', my_role text default 'Support',
  wanted_role text default 'ADC', mood text default 'tilt'
) returns text language plpgsql security definer set search_path = public as $$
declare
  m bigint;
  bot uuid := dev.bot_id(nick);
begin
  if bot is null then return 'Robô "' || nick || '" não existe. Crie com dev.create_bot primeiro.'; end if;
  delete from duo_queue where user_id = bot;
  insert into duo_queue (user_id, queue_type, my_role, wanted_role, mood, uses_mic)
  values (bot, queue, my_role, wanted_role, mood, true);
  m := public.try_match(bot);
  return case when m is null then 'Robô na fila, esperando alguém compatível.' else 'Duo encontrado! Proposta ' || m end;
end $$;

-- o robô responde à proposta pendente dele (aceitar = true, recusar = false)
create or replace function dev.bot_respond(nick text, accept boolean default true)
returns text language plpgsql security definer set search_path = public as $$
declare
  m duo_matches%rowtype;
  other uuid;
  bot uuid := dev.bot_id(nick);
begin
  if bot is null then return 'Robô "' || nick || '" não existe.'; end if;
  select * into m from duo_matches
  where status = 'proposed' and bot in (player_a, player_b)
  order by created_at desc limit 1 for update;
  if not found then return 'O robô não tem proposta pendente.'; end if;
  other := case when bot = m.player_a then m.player_b else m.player_a end;

  if not accept then
    update duo_matches set status = 'declined' where id = m.id;
    delete from duo_queue where user_id = bot;
    update duo_queue set status = 'searching', match_id = null where user_id = other and match_id = m.id;
    return 'Robô recusou. Você volta para a fila.';
  end if;

  if bot = m.player_a then
    update duo_matches set a_accepted = true where id = m.id returning * into m;
  else
    update duo_matches set b_accepted = true where id = m.id returning * into m;
  end if;

  if m.a_accepted and m.b_accepted then
    update duo_matches set status = 'accepted' where id = m.id;
    delete from duo_queue where match_id = m.id;
    insert into friendships (requester_id, addressee_id, status) values (m.player_a, m.player_b, 'accepted') on conflict do nothing;
    update friendships set status = 'accepted'
      where least(requester_id, addressee_id) = least(m.player_a, m.player_b)
        and greatest(requester_id, addressee_id) = greatest(m.player_a, m.player_b);
    return 'Robô aceitou e você também: duo formado!';
  end if;
  return 'Robô aceitou. Agora aceite no site.';
end $$;

-- "envelhece" o último duo formado de um jogador em 16 minutos,
-- para o card de avaliação aparecer sem esperar
-- (o último duo formado com qualquer robô)
create or replace function dev.age_last_duo()
returns text language plpgsql security definer set search_path = public as $$
declare mid bigint;
begin
  select m.id into mid from duo_matches m
  join profiles a on a.id = m.player_a
  join profiles b on b.id = m.player_b
  where m.status = 'accepted' and (a.riot_tag_line = 'BOT' or b.riot_tag_line = 'BOT')
  order by m.created_at desc limit 1;
  if mid is null then return 'Nenhum duo formado encontrado.'; end if;
  update duo_matches set created_at = now() - interval '16 minutes' where id = mid;
  delete from match_reviews where match_id = mid;
  return 'Duo ' || mid || ' envelhecido: recarregue o site para ver o card de avaliação.';
end $$;

-- mostra o que está acontecendo agora na fila
create or replace view dev.fila_agora as
  select p.nickname, p.riot_tag_line = 'BOT' as robo, q.queue_type, q.my_role, q.wanted_role, q.mood,
         q.status, q.match_id, now() - q.joined_at as esperando
  from public.duo_queue q join public.profiles p on p.id = q.user_id
  order by q.joined_at;

create or replace view dev.propostas as
  select m.id, a.nickname as jogador_a, b.nickname as jogador_b, m.queue_type, m.status,
         m.a_accepted, m.b_accepted, m.created_at
  from public.duo_matches m
  join public.profiles a on a.id = m.player_a
  join public.profiles b on b.id = m.player_b
  order by m.created_at desc;

-- apaga todos os robôs (e, em cascata, fila, propostas, amizades e avaliações deles)
create or replace function dev.cleanup()
returns text language plpgsql security definer set search_path = public, auth as $$
declare n int;
begin
  delete from auth.users where email like 'bot-%@duoup.test';
  get diagnostics n = row_count;
  return n || ' robô(s) removido(s).';
end $$;

revoke all on all functions in schema dev from public, anon, authenticated;


-- #####################################################################
-- ROTEIRO DE TESTE (nada aqui precisa ser editado)
-- Rode UM comando por vez: apague o que tiver no SQL Editor, cole
-- só a linha do passo e clique em Run.
-- #####################################################################

-- 1) Criar o robô (Suporte, Ouro III, vindo de 2 derrotas):
--    select dev.create_bot('Robo Suporte', 'GOLD', 'III', 'Support', 'Mid', 'LLWLW');

-- 2) Robô entra na fila Solo/Duo como Suporte procurando Atirador, clima "Sair do tilt":
--    select dev.bot_join('Robo Suporte', 'solo', 'Support', 'ADC', 'tilt');

-- 3) No SITE: Fila de duo -> Solo/Duo -> eu jogo de Atirador -> quero Suporte
--    -> Sair do tilt -> Entrar na fila.  Em até 3s aparece "Duo encontrado".

-- 4) Robô aceita (depois clique em Aceitar no site):
--    select dev.bot_respond('Robo Suporte', true);
--    Para testar a recusa: select dev.bot_respond('Robo Suporte', false);

-- 5) Card de avaliação sem esperar 15 minutos (depois recarregue o site):
--    select dev.age_last_duo();

-- Ver a fila e as propostas:   select * from dev.fila_agora;   select * from dev.propostas;
-- Limpar os robôs:             select dev.cleanup();
-- Antes de colocar no ar:      drop schema dev cascade;
