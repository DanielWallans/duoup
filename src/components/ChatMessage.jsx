import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { FaReply, FaFlag, FaThumbsUp, FaHeart, FaLaughSquint, FaThumbsDown } from 'react-icons/fa';
import Burst from './Burst';
import { DEFAULT_AVATAR } from '../api';
import '../styles/ChatMessage.css';

// O banco guarda a reação como texto (o emoji original); na tela viram ícones
const REACTIONS = [
  { key: '👍', Icon: FaThumbsUp, label: 'Curtir', color: 'var(--arcane)' },
  { key: '❤️', Icon: FaHeart, label: 'Amei', color: 'var(--ember)' },
  { key: '😂', Icon: FaLaughSquint, label: 'Engraçado', color: 'var(--gold-bright)' },
  { key: '👎', Icon: FaThumbsDown, label: 'Não curti', color: 'var(--mist-dim)' },
];
const reactionOf = (key) => REACTIONS.find((r) => r.key === key) || REACTIONS[0];

// botão de reação com o "pulo" do ícone e a explosão de partículas
const ReactionButton = ({ reaction, active, onClick, className, children }) => {
  const [burst, setBurst] = React.useState(0);
  const { Icon } = reaction;
  return (
    <button
      type="button"
      className={`${className} ${active ? 'reacted' : ''}`}
      style={{ '--react-color': reaction.color }}
      onClick={() => { if (!active) setBurst((b) => b + 1); onClick(); }}
      aria-label={reaction.label}
      aria-pressed={active}
      title={reaction.label}
    >
      <span className="react-icon">
        <Icon key={burst} className={burst ? 'icon-pop' : undefined} />
        <Burst trigger={burst} color={reaction.color} size={0.8} />
      </span>
      {children}
    </button>
  );
};

const ChatMessage = ({ message, currentUser, onUserClick, onReactionClick, onReply, onReport }) => {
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
            {REACTIONS.map((r) => (
              <ReactionButton key={r.key} reaction={r} className="emoji-option" active={userHasReacted(r.key)} onClick={() => onReactionClick(message.id, r.key)} />
            ))}
            <button className="reply-button" onClick={() => onReply(message)} aria-label="Responder" title="Responder">
              <FaReply />
            </button>
            {!isSentByCurrentUser && onReport && (
              <button className="reply-button report-button" onClick={() => onReport(message)} aria-label="Denunciar mensagem" title="Denunciar">
                <FaFlag />
              </button>
            )}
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
                  <ReactionButton
                    reaction={reactionOf(emoji)}
                    className="reaction-badge"
                    active={userHasReacted(emoji)}
                    onClick={() => currentUser && onReactionClick(message.id, emoji)}
                  >
                    <span>{reactors.length}</span>
                  </ReactionButton>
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

