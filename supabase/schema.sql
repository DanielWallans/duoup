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
