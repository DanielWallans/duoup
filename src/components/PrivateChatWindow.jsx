import React, { useState, useEffect, useRef, useCallback } from 'react';
import { FaTimes, FaMinus, FaPaperPlane, FaWindowMaximize } from 'react-icons/fa';
import { toast } from 'react-toastify';
import { supabase } from '../supabase';
import { getPrivateMessages, sendPrivateMessage, markDmRead, DEFAULT_AVATAR, friendlyError } from '../api';
import useBlocked from '../useBlocked';
import '../styles/PrivateChatWindow.css';

const PrivateChatWindow = ({ currentUser, friend, onClose, onRead }) => {
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [minimized, setMinimized] = useState(false);
  const [unread, setUnread] = useState(0);
  const minimizedRef = useRef(false);
  minimizedRef.current = minimized;
  const messagesEndRef = useRef(null);
  const myId = currentUser?.uid;
  const friendId = friend?.uid;
  const isBlocked = useBlocked(myId).has(friendId);

  const load = useCallback(async () => {
    if (!myId || !friendId) return;
    try {
      setMessages(await getPrivateMessages(myId, friendId));
    } catch (error) {
      console.error('Erro ao carregar conversa:', error);
    }
  }, [myId, friendId]);

  useEffect(() => {
    if (!myId || !friendId) return;
    load();
    // O RLS garante que só chegam mensagens em que sou remetente ou destinatário
    const channel = supabase
      .channel(`dm-${[myId, friendId].sort().join('-')}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'private_messages' }, (payload) => {
        const m = payload.new;
        const isThisChat = (m.sender_id === myId && m.recipient_id === friendId) || (m.sender_id === friendId && m.recipient_id === myId);
        if (!isThisChat) return;
        setMessages(prev => (prev.some(p => p.id === m.id) ? prev : [...prev, m]));
        // minimizada: conta as mensagens novas do amigo para mostrar no cabeçalho
        if (m.sender_id === friendId && minimizedRef.current) setUnread((n) => n + 1);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [load, myId, friendId]);

  useEffect(() => {
    if (!minimized) messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, minimized]);

  // conversa aberta e visível: marca como lida (some o aviso do botão e da aba)
  const markRead = useCallback(() => {
    if (!myId || !friendId || minimizedRef.current || document.hidden) return;
    markDmRead(friendId).then(() => onRead?.()).catch(() => {});
  }, [myId, friendId, onRead]);

  useEffect(() => { markRead(); }, [markRead, minimized, messages.length]);
  useEffect(() => {
    const onVisible = () => markRead();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [markRead]);

  const toggleMinimized = () => {
    setMinimized((v) => !v);
    setUnread(0);
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (newMessage.trim() === '') return;
    try {
      await sendPrivateMessage(myId, friendId, newMessage);
      setNewMessage('');
    } catch (error) {
      console.error('Erro ao enviar mensagem privada:', error);
      toast.error(friendlyError(error, 'Só é possível conversar com amigos.'));
    }
  };

  if (!currentUser || !friend) {
    return <div className="private-chat-window loading"></div>;
  }

  return (
    <div className={`private-chat-window ${minimized ? 'minimized' : ''}`}>
      <div
        className="chat-window-header"
        onClick={toggleMinimized}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleMinimized(); } }}
        aria-expanded={!minimized}
        aria-label={minimized ? `Abrir conversa com ${friend.nickname}` : `Minimizar conversa com ${friend.nickname}`}
      >
        <div className="friend-info-header">
          <img src={friend.avatarImageUrl || DEFAULT_AVATAR} alt={friend.nickname} />
          <span>{friend.nickname}</span>
          {minimized && unread > 0 && <span className="chat-unread">{unread > 9 ? '9+' : unread}</span>}
        </div>
        <div className="chat-window-actions">
          <button onClick={(e) => { e.stopPropagation(); toggleMinimized(); }} aria-label={minimized ? 'Abrir conversa' : 'Minimizar conversa'} title={minimized ? 'Abrir' : 'Minimizar'}>
            {minimized ? <FaWindowMaximize /> : <FaMinus />}
          </button>
          <button onClick={(e) => { e.stopPropagation(); onClose(friend.uid); }} aria-label="Fechar conversa" title="Fechar"><FaTimes /></button>
        </div>
      </div>
      <div className="chat-window-messages">
        {isBlocked && <p className="message system">Você bloqueou este jogador. Desbloqueie no perfil para conversar de novo.</p>}
        {!isBlocked && messages.map(msg => (
          <p key={msg.id} className={`message ${msg.sender_id === myId ? 'sent' : 'received'}`}>
            {msg.text}
          </p>
        ))}
        <div ref={messagesEndRef} />
      </div>
      <form className="chat-window-form" onSubmit={handleSendMessage}>
        <input type="text" className="chat-window-input" disabled={isBlocked} placeholder={isBlocked ? 'Jogador bloqueado' : 'Digite uma mensagem...'} maxLength={1000} value={newMessage} onChange={(e) => setNewMessage(e.target.value)} />
        <button type="submit" className="chat-window-send-button" disabled={isBlocked}>
          <FaPaperPlane />
        </button>
      </form>
    </div>
  );
};

export default PrivateChatWindow;
