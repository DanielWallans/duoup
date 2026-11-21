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
