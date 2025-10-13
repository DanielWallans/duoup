import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FaUserFriends } from 'react-icons/fa';
import PrivateChatWindow from './PrivateChatWindow';
import SocialPanel from './SocialPanel';
import '../styles/SocialBar.css';

const SocialBar = ({ user }) => {
  const [isPanelOpen, setPanelOpen] = useState(false);
  const [openChats, setOpenChats] = useState([]);

  const openChat = (targetUser) => {
    if (user.uid === targetUser.uid) return;
    if (!openChats.find(chat => chat.uid === targetUser.uid)) {
      setOpenChats(prevChats => [...prevChats, targetUser]);
    }
    setPanelOpen(false);
  };

  const closeChat = (targetId) => {
    setOpenChats(prevChats => prevChats.filter(chat => chat.uid !== targetId));
  };

  return (
    <div className="social-bar-container">
      <div className="private-chats-area">
        {openChats.map(chatUser => (
          <PrivateChatWindow 
            key={chatUser.uid} 
            currentUser={user} // Passa o utilizador logado
            friend={chatUser}    // Passa os dados do amigo
            onClose={closeChat} 
          />
        ))}
      </div>
      <div className="friends-list-widget">
        <AnimatePresence>
          {isPanelOpen && (
            <motion.div
              className="friends-list-panel"
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0 }}
            >
              <SocialPanel user={user} onUserClick={openChat} />
            </motion.div>
          )}
        </AnimatePresence>
        <button className="friends-list-toggle" onClick={() => setPanelOpen(!isPanelOpen)}>
          <FaUserFriends />
          <span>Amigos e Chat</span>
        </button>
      </div>
    </div>
  );
};

export default SocialBar;