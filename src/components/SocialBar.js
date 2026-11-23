import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FaUserFriends, FaChevronDown } from 'react-icons/fa';
import { supabase } from '../supabase';
import { getFriendships } from '../api';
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

  const closeChat = (targetId) => {
    setOpenChats((prev) => prev.filter((chat) => chat.uid !== targetId));
  };

  const pending = requests.length;

  return (
    <div className="social-bar-container">
      <div className="private-chats-area">
        {openChats.map((chatUser) => (
          <PrivateChatWindow key={chatUser.uid} currentUser={user} friend={chatUser} onClose={closeChat} />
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
              />
            </motion.div>
          )}
        </AnimatePresence>
        <button
          className={`friends-list-toggle ${pending ? 'has-requests' : ''}`}
          onClick={() => setPanelOpen(!isPanelOpen)}
          aria-expanded={isPanelOpen}
          aria-label={pending ? `Amigos e Chat: ${pending} ${pending === 1 ? 'pedido de amizade' : 'pedidos de amizade'}` : 'Amigos e Chat'}
        >
          <FaUserFriends />
          <span>Amigos e Chat</span>
          {pending > 0 && (
            <motion.span
              key={pending}
              className="friends-toggle-badge"
              initial={{ scale: 0.4 }}
              animate={{ scale: [1.35, 1] }}
              transition={{ duration: 0.4 }}
            >
              {pending > 9 ? '9+' : pending}
            </motion.span>
          )}
          <FaChevronDown className={`friends-toggle-chevron ${isPanelOpen ? '' : 'up'}`} />
        </button>
      </div>
    </div>
  );
};

export default SocialBar;
