import React from 'react';
import { motion } from 'framer-motion';
import '../styles/ChatMessage.css';

const ChatMessage = ({ message, currentUser, onUserClick }) => {
  // Verifica se a mensagem pertence ao usuário logado
  const isSentByCurrentUser = currentUser && message.user.uid === currentUser.uid;

  const timestamp = message.timestamp?.toDate ? 
    message.timestamp.toDate() : 
    new Date();

  // Função para chamar o popover
  const handleUserClick = (event) => {
    if (!isSentByCurrentUser && onUserClick) {
      event.stopPropagation();
      const rect = event.currentTarget.getBoundingClientRect();
      onUserClick(message.user, { x: rect.left, y: rect.bottom + 5 });
    }
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 200, damping: 25 }}
      // O container principal agora controla a direção
      className={`message-wrapper ${isSentByCurrentUser ? 'sent' : 'received'}`}
    >
      {/* 1. ÍCONE DO AVATAR ADICIONADO */}
      <img 
        src={message.user.avatarUrl || 'https://i.imgur.com/8c7eFp3.png'} 
        alt={message.user.nickname} 
        className="chat-message-avatar"
        onClick={handleUserClick} // Também é clicável
      />
      
      {/* Container para todo o conteúdo da mensagem */}
      <div className="chat-message-container">
        <div 
          className="message-header" 
          onClick={handleUserClick} // Nick e elo são clicáveis
        >
          <span className="message-nickname">{message.user.nickname}</span>
          <span className="message-elo-badge">{message.user.eloSoloQ || 'Unranked'}</span>
        </div>
        <div className="message-body">
          <p>{message.text}</p>
        </div>
        <div className="message-footer">
          <span>{timestamp.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
      </div>
    </motion.div>
  );
};

export default ChatMessage;