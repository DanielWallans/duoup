-- =====================================================================
-- DuoUp - Fila de duo (matchmaking)
-- Rode no SQL Editor depois do perfil-extra.sql. Pode rodar de novo.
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
returns boolean language sql immutable as $
  select case when a < 0 or b < 0 then greatest(a, b) <= 2 + max_gap else abs(a - b) <= max_gap end;
$;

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
  order by
    ((p.recent_form ->> 'streakType') is not distinct from (me_prof.recent_form ->> 'streakType')) desc,
    (q.mood = me.mood) desc,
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
