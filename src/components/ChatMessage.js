import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { FaReply } from 'react-icons/fa';
import { DEFAULT_AVATAR } from '../api';
import '../styles/ChatMessage.css';

const availableReactions = ['👍', '❤️', '😂', '👎'];

const ChatMessage = ({ message, currentUser, onUserClick, onReactionClick, onReply }) => {
  const isSentByCurrentUser = currentUser && message.user.uid === currentUser.uid;
  const [showPicker, setShowPicker] = useState(false);
  const [tooltip, setTooltip] = useState({ visible: false, reactors: [] });

  const timestamp = message.createdAt ? new Date(message.createdAt) : new Date();
  
  const userHasReacted = (emoji) => {
    if (!currentUser) return false;
    return message.reactions?.[emoji]?.some(reactor => reactor.uid === currentUser.uid);
  };
  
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
      className={`message-wrapper ${isSentByCurrentUser ? 'sent' : 'received'}`}
      onMouseEnter={() => setShowPicker(true)}
      onMouseLeave={() => setShowPicker(false)}
    >
      <img 
        src={message.user.avatarUrl || DEFAULT_AVATAR} 
        alt={message.user.nickname} 
        className="chat-message-avatar"
        onClick={handleUserClick}
      />
      
      <div className="chat-message-container">
        {showPicker && currentUser && (
          <div className="emoji-picker">
            {availableReactions.map(emoji => (
              <button 
                key={emoji} 
                className={`emoji-option ${userHasReacted(emoji) ? 'reacted' : ''}`}
                onClick={() => onReactionClick(message.id, emoji)}
              >
                {emoji}
              </button>
            ))}
            <button className="reply-button" onClick={() => onReply(message)}>
              <FaReply />
            </button>
          </div>
        )}

        <div className="message-header" onClick={handleUserClick}>
          <span className="message-nickname">{message.user.nickname}</span>
          <span className="message-elo-badge">{message.user.eloSoloQ || 'Unranked'}</span>
        </div>
        <div className="message-body">
          {message.replyingTo && (
            <div className="reply-quote">
              <div className="reply-line"></div>
              <div className="reply-content">
                <span className="reply-user">{message.replyingTo.originalSenderNickname}</span>
                <p className="reply-text">{message.replyingTo.originalMessageText}</p>
              </div>
            </div>
          )}
          <p>{message.text}</p>
        </div>
        <div className="message-footer">
          <span>{timestamp.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        
        {message.reactions && Object.keys(message.reactions).length > 0 && (
          <div className="reactions-display">
            {Object.entries(message.reactions).map(([emoji, reactors]) => (
              reactors.length > 0 && (
                <div 
                  key={emoji} 
                  className="reaction-badge-wrapper"
                  onMouseEnter={() => setTooltip({ visible: true, reactors })}
                  onMouseLeave={() => setTooltip({ visible: false, reactors: [] })}
                >
                  <div className={`reaction-badge ${userHasReacted(emoji) ? 'reacted' : ''}`}>
                    <span>{emoji}</span>
                    <span>{reactors.length}</span>
                  </div>
                  {tooltip.visible && tooltip.reactors === reactors && (
                    <motion.div 
                      className="reaction-tooltip"
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                    >
                      {tooltip.reactors.map(reactor => (
                        <Link to={`/profile/${reactor.uid}`} key={reactor.uid} className="tooltip-user-link">
                          {reactor.nickname}
                        </Link>
                      ))}
                    </motion.div>
                  )}
                </div>
              )
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
};

export default ChatMessage;

