-- #####################################################################
-- DuoUp - LIMPEZA DOS DADOS DE TESTE (rodar uma vez, antes de publicar)
--
-- APAGA: posts, curtidas, comentários, chat geral, reações, chat privado,
--        fila, propostas de duo, avaliações de duo, feedbacks/reputação,
--        pedidos de vínculo Riot pendentes, os jogadores-robô e a conta
--        de teste "Te".
-- MANTÉM: as contas reais e os perfis (nickname, bio, rotas, conta Riot
--         vinculada, fundo escolhido, honra e Clash).
--
-- Cole o arquivo inteiro no SQL Editor e clique em Run.
-- Tudo roda numa transação: se algo der erro, nada é apagado.
-- #####################################################################

begin;

-- jogadores-robô da simulação (se ainda existirem); remove tudo ligado a eles em cascata
delete from auth.users where email like 'bot-%@duoup.test';

-- conta de teste "Te" (login e perfil); remove tudo ligado a ela em cascata
delete from auth.users where id = '4436e4f9-d2a3-4a41-9736-0b27f4df0671';

-- feed da Taverna (curtidas e comentários saem junto, em cascata)
delete from public.posts;

-- chats (reações saem junto com as mensagens do chat geral)
delete from public.general_messages;
delete from public.private_messages;

-- fila de duo, propostas e avaliações depois do duo
delete from public.duo_queue;
delete from public.duo_matches;

-- reputação: zera os feedbacks dados durante os testes
delete from public.profile_feedback;

-- verificações de conta Riot que ficaram pela metade
delete from public.riot_link_requests;

-- AMIZADES: por padrão são mantidas. Para zerar também, apague os dois
-- traços do começo da linha abaixo antes de rodar:
-- delete from public.friendships;

-- remove a simulação (funções de teste), se ela ainda estiver instalada
drop schema if exists dev cascade;

commit;

-- Conferência: deve mostrar zero em tudo, menos perfis e amizades
select
  (select count(*) from public.profiles)          as perfis,
  (select count(*) from public.friendships)       as amizades,
  (select count(*) from public.posts)             as posts,
  (select count(*) from public.general_messages)  as chat_geral,
  (select count(*) from public.private_messages)  as chat_privado,
  (select count(*) from public.duo_matches)       as duos,
  (select count(*) from public.profile_feedback)  as avaliacoes;
