import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FaUserFriends, FaChevronDown } from 'react-icons/fa';
import { supabase } from '../supabase';
import { toast } from 'react-toastify';
import { getFriendships, getUnreadDmCounts } from '../api';
import { setTabCount } from '../tabBadge';
import PrivateChatWindow from './PrivateChatWindow';
import SocialPanel from './SocialPanel';
import '../styles/SocialBar.css';

const SocialBar = ({ user }) => {
  const [isPanelOpen, setPanelOpen] = useState(false);
  const [openChats, setOpenChats] = useState([]);
  const [friends, setFriends] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('friends');
  const lastRequests = useRef(0);
  const [unread, setUnread] = useState({}); // { amigoId: mensagens não lidas }
  const friendsRef = useRef([]);
  friendsRef.current = friends;
  const openChatsRef = useRef([]);
  openChatsRef.current = openChats;

  // amizades ficam aqui (e não no painel) para o aviso de pedido aparecer com o painel fechado
  const load = useCallback(async () => {
    try {
      const data = await getFriendships(user.uid);
      setFriends(data.friends);
      setRequests(data.requests);
    } catch (error) {
      console.error('Erro ao buscar lista de amigos:', error);
    } finally {
      setLoading(false);
    }
  }, [user.uid]);

  useEffect(() => {
    load();
    const channel = supabase
      .channel(`friendships-${user.uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, load)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [load, user.uid]);

  // mensagens privadas não lidas (setup.sql, seção 11)
  const loadUnread = useCallback(async () => {
    try { setUnread(await getUnreadDmCounts()); } catch { /* seção 11 do SQL ainda não rodada */ }
  }, []);

  useEffect(() => {
    loadUnread();
    const channel = supabase
      .channel(`dm-unread-${user.uid}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'private_messages', filter: `recipient_id=eq.${user.uid}` }, (payload) => {
        loadUnread();
        // conversa fechada: avisa quem mandou, com atalho para abrir
        const senderId = payload.new.sender_id;
        if (openChatsRef.current.some((c) => c.uid === senderId)) return;
        const friend = friendsRef.current.find((f) => f.uid === senderId);
        if (!friend) return;
        toast.info(`Nova mensagem de ${friend.nickname}`, {
          toastId: `dm-${senderId}`,
          onClick: () => openChatRef.current(friend),
        });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'private_messages', filter: `recipient_id=eq.${user.uid}` }, loadUnread)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user.uid, loadUnread]);

  const unreadTotal = Object.values(unread).reduce((a, b) => a + b, 0);
  useEffect(() => { setTabCount('mensagens', unreadTotal); }, [unreadTotal]);

  // chegou pedido novo: a aba "Pedidos" vira a aba aberta
  useEffect(() => {
    if (requests.length > lastRequests.current) setTab('requests');
    if (requests.length === 0 && tab === 'requests') setTab('friends');
    lastRequests.current = requests.length;
  }, [requests.length, tab]);

  const openChat = (targetUser) => {
    if (user.uid === targetUser.uid) return;
    if (!openChats.find((chat) => chat.uid === targetUser.uid)) {
      setOpenChats((prev) => [...prev, targetUser]);
    }
    setPanelOpen(false);
  };

  const openChatRef = useRef(openChat);
  openChatRef.current = openChat;

  const closeChat = (targetId) => {
    setOpenChats((prev) => prev.filter((chat) => chat.uid !== targetId));
  };

  const pending = requests.length;
  const alerts = pending + unreadTotal;
  const alertLabel = [
    pending ? `${pending} ${pending === 1 ? 'pedido de amizade' : 'pedidos de amizade'}` : null,
    unreadTotal ? `${unreadTotal} ${unreadTotal === 1 ? 'mensagem não lida' : 'mensagens não lidas'}` : null,
  ].filter(Boolean).join(' e ');

  return (
    <div className="social-bar-container">
      <div className="private-chats-area">
        {openChats.map((chatUser) => (
          <PrivateChatWindow key={chatUser.uid} currentUser={user} friend={chatUser} onClose={closeChat} onRead={loadUnread} />
        ))}
      </div>
      <div className="friends-list-widget">
        <AnimatePresence>
          {isPanelOpen && (
            <motion.div
              className="friends-list-panel"
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
            >
              <SocialPanel
                user={user}
                friends={friends}
                requests={requests}
                loading={loading}
                tab={tab}
                onTab={setTab}
                onChanged={load}
                onUserClick={openChat}
                unread={unread}
              />
            </motion.div>
          )}
        </AnimatePresence>
        <button
          className={`friends-list-toggle ${alerts ? 'has-requests' : ''}`}
          onClick={() => setPanelOpen(!isPanelOpen)}
          aria-expanded={isPanelOpen}
          aria-label={alerts ? `Amigos e Chat: ${alertLabel}` : 'Amigos e Chat'}
          title={alerts ? alertLabel : undefined}
        >
          <FaUserFriends />
          <span>Amigos e Chat</span>
          {alerts > 0 && (
            <motion.span
              key={alerts}
              className="friends-toggle-badge"
              initial={{ scale: 0.4 }}
              animate={{ scale: [1.35, 1] }}
              transition={{ duration: 0.4 }}
            >
              {alerts > 9 ? '9+' : alerts}
            </motion.span>
          )}
          <FaChevronDown className={`friends-toggle-chevron ${isPanelOpen ? '' : 'up'}`} />
        </button>
      </div>
    </div>
  );
};

export default SocialBar;
