import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Header from '../components/Header';
import ChatMessage from '../components/ChatMessage';
import UserPopover from '../components/UserPopover';
import Feed, { ReportDialog } from '../components/Feed';
import HomeSidebar from '../components/HomeSidebar';
import { motion, AnimatePresence } from 'framer-motion';
import { FaPaperPlane, FaTimes } from 'react-icons/fa';
import { toast } from 'react-toastify';
import { supabase } from '../supabase';
import { getGeneralMessages, sendGeneralMessage, toggleReaction, sendFriendRequest, friendlyError } from '../api';
import useBlocked from '../useBlocked';
import '../styles/HomePage.css';

const HomePage = ({ user }) => {
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [tab, setTab] = useState('feed');
  const [searchParams] = useSearchParams();
  const focusPost = searchParams.get('post');
  useEffect(() => { if (focusPost) setTab('feed'); }, [focusPost]);
  const messageFeedRef = useRef(null);
  const [popover, setPopover] = useState({ visible: false, userData: null, position: { x: 0, y: 0 } });
  const [replyingTo, setReplyingTo] = useState(null);
  const [reporting, setReporting] = useState(null); // { kind: 'message', id }
  const blocked = useBlocked(user?.uid);

  const loadMessages = useCallback(async () => {
    try {
      setMessages(await getGeneralMessages(50));
    } catch (error) {
      console.error('Erro ao carregar o chat:', error);
    }
  }, []);

  // Chat geral em tempo real
  useEffect(() => {
    loadMessages();
    const channel = supabase
      .channel('general-chat')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'general_messages' }, loadMessages)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, loadMessages)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [loadMessages]);

  useEffect(() => {
    if (messageFeedRef.current) {
      messageFeedRef.current.scrollTop = messageFeedRef.current.scrollHeight;
    }
  }, [messages, tab]);

  const handleUserClick = (targetUser, position) => {
    if (user?.uid === targetUser.uid) return;
    setPopover({ visible: true, userData: targetUser, position });
  };
  const closePopover = () => { setPopover({ visible: false, userData: null, position: { x: 0, y: 0 } }); };

  const handleAddFriend = async (targetId) => {
    if (!user) return toast.error('Você precisa estar logado para adicionar amigos.');
    if (!targetId || user.uid === targetId) return;
    try {
      await sendFriendRequest(user.uid, targetId);
      toast.success('Pedido de amizade enviado!');
    } catch (error) {
      console.error('Erro ao adicionar amigo:', error);
      toast.error(error.message || 'Não foi possível enviar o pedido.');
    }
  };

  const handleSetReply = (message) => { setReplyingTo(message); };
  const cancelReply = () => { setReplyingTo(null); };

  const handleReaction = async (messageId, emoji) => {
    if (!user) return;
    const msg = messages.find(m => m.id === messageId);
    const already = !!msg?.reactions?.[emoji]?.some(r => r.uid === user.uid);
    try {
      await toggleReaction(user.uid, messageId, emoji, already);
    } catch (error) {
      console.error('Erro ao reagir:', error);
      toast.error(friendlyError(error, 'Não foi possível reagir.'));
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (newMessage.trim() === '' || !user) return;
    try {
      await sendGeneralMessage(user.uid, newMessage, replyingTo?.id || null);
      setNewMessage('');
      setReplyingTo(null);
    } catch (error) {
      console.error('Erro ao enviar mensagem:', error);
      toast.error(friendlyError(error, 'Não foi possível enviar a mensagem.'));
    }
  };

  return (
    <div className="home-page-terminal">
      <Header user={user} />
      <main className="terminal-layout">
        <HomeSidebar user={user} />
        <section className="taverna-center">
        <div className="taverna-tabs" role="tablist" aria-label="Feed e chat geral">
          {[['feed', 'Feed'], ['chat', 'Chat geral']].map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
              {label}
              {tab === id && <motion.span layoutId="taverna-tab-mark" className="taverna-tab-mark" />}
            </button>
          ))}
        </div>
        {tab === 'feed' ? (
          <div className="taverna-feed"><Feed user={user} /></div>
        ) : (
        <div className="chat-window-terminal">
          <div className="message-feed-terminal" ref={messageFeedRef}>
            <AnimatePresence>
              {messages.filter((msg) => !blocked.has(msg.user?.uid)).map(msg => (
                <ChatMessage
                  key={msg.id}
                  message={msg}
                  currentUser={user}
                  onUserClick={handleUserClick}
                  onReactionClick={handleReaction}
                  onReply={handleSetReply}
                  onReport={user ? (m) => setReporting({ kind: 'message', id: m.id }) : null}
                />
              ))}
            </AnimatePresence>
          </div>
          <div className="message-input-area">
            <AnimatePresence>
              {replyingTo && (
                <motion.div className="reply-preview-bar" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
                  <div className="reply-preview-content">
                    <span>Respondendo a <strong>{replyingTo.user.nickname}</strong></span>
                    <p>"{replyingTo.text}"</p>
                  </div>
                  <button onClick={cancelReply} className="cancel-reply-button"><FaTimes /></button>
                </motion.div>
              )}
            </AnimatePresence>
            {user ? (
              <form className="message-input-form-terminal" onSubmit={handleSendMessage}>
                <input type="text" className="message-input-terminal" placeholder="Digite a sua mensagem..." maxLength={1000} value={newMessage} onChange={(e) => setNewMessage(e.target.value)} />
                <button type="submit" className="send-button-terminal"><FaPaperPlane /></button>
              </form>
            ) : (
              <div className="login-prompt-bar">
                <Link to="/login" className="login-prompt-button">Faça login para participar do chat!</Link>
              </div>
            )}
          </div>
        </div>
        )}
        </section>
      </main>
      <AnimatePresence>{reporting && <ReportDialog target={reporting} onClose={() => setReporting(null)} />}</AnimatePresence>
      <AnimatePresence>
        {popover.visible && (
          <UserPopover user={popover.userData} position={popover.position} onClose={closePopover} onAddFriend={handleAddFriend} />
        )}
      </AnimatePresence>
    </div>
  );
};

export default HomePage;
