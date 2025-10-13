import React, { useState, useEffect, useRef, useMemo } from 'react';
import { FaTimes, FaMinus, FaPaperPlane } from 'react-icons/fa';
import '../styles/PrivateChatWindow.css';

import { db } from '../firebase';
import { collection, query, onSnapshot, orderBy, addDoc, serverTimestamp } from 'firebase/firestore';

const PrivateChatWindow = ({ currentUser, friend, onClose }) => {
  // 1. Todos os Hooks são chamados no topo, incondicionalmente.
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const messagesEndRef = useRef(null);

  // 2. Usamos 'useMemo' para calcular o chatId de forma segura.
  //    Ele só será recalculado se 'currentUser' ou 'friend' mudarem.
  const chatId = useMemo(() => {
    if (!currentUser || !friend) return null;
    return [currentUser.uid, friend.uid].sort().join('_');
  }, [currentUser, friend]);

  // 3. O useEffect agora depende do 'chatId' e tem uma guarda interna.
  useEffect(() => {
    if (!chatId) return; // Não faz nada se o chatId ainda não estiver pronto.

    const messagesRef = collection(db, 'chats', chatId, 'messages');
    const q = query(messagesRef, orderBy('timestamp', 'asc'));

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const msgs = [];
      querySnapshot.forEach(doc => {
        msgs.push({ id: doc.id, ...doc.data() });
      });
      setMessages(msgs);
    });

    return () => unsubscribe();
  }, [chatId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (newMessage.trim() === '' || !chatId) return;
    const messagesRef = collection(db, 'chats', chatId, 'messages');
    await addDoc(messagesRef, {
      text: newMessage,
      senderId: currentUser.uid,
      timestamp: serverTimestamp()
    });
    setNewMessage('');
  };

  // 4. A verificação final acontece aqui, antes de renderizar o JSX principal.
  if (!currentUser || !friend) {
    // Retorna uma janela de "carregando" para manter o layout consistente.
    return <div className="private-chat-window loading"></div>;
  }

  return (
    <div className="private-chat-window">
      <div className="chat-window-header">
        <div className="friend-info-header">
          {/* O avatar do amigo agora é exibido corretamente */}
          <img src={friend.avatarImageUrl || 'https://i.imgur.com/8c7eFp3.png'} alt={friend.nickname} />
          <span>{friend.nickname}</span>
        </div>
        <div className="chat-window-actions">
          <button><FaMinus /></button>
          <button onClick={() => onClose(friend.uid)}><FaTimes /></button>
        </div>
      </div>
      <div className="chat-window-messages">
        {messages.map(msg => (
          <p key={msg.id} className={`message ${msg.senderId === currentUser.uid ? 'sent' : 'received'}`}>
            {msg.text}
          </p>
        ))}
        <div ref={messagesEndRef} />
      </div>
      {/* O formulário agora tem um botão de envio visível */}
      <form className="chat-window-form" onSubmit={handleSendMessage}>
        <input 
          type="text" 
          className="chat-window-input" 
          placeholder="Digite uma mensagem..."
          value={newMessage}
          onChange={(e) => setNewMessage(e.target.value)}
        />
        <button type="submit" className="chat-window-send-button">
          <FaPaperPlane />
        </button>
      </form>
    </div>
  );
};

export default PrivateChatWindow;

