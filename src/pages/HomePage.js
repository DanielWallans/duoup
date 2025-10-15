import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import Header from '../components/Header';
import ChatMessage from '../components/ChatMessage';
import UserPopover from '../components/UserPopover';
import { motion, AnimatePresence } from 'framer-motion';
import { FaPaperPlane, FaCircle, FaTimes } from 'react-icons/fa';
import '../styles/HomePage.css';

import { db } from '../firebase';
import { collection, query, onSnapshot, orderBy, addDoc, serverTimestamp, getDocs, limit, doc, getDoc, updateDoc, arrayUnion, arrayRemove, setDoc } from 'firebase/firestore';
import { toast } from 'react-toastify';

const HomePage = ({ user }) => {
  const [messages, setMessages] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const messageFeedRef = useRef(null);
  const [popover, setPopover] = useState({ visible: false, userData: null, position: { x: 0, y: 0 } });
  const [replyingTo, setReplyingTo] = useState(null);

  useEffect(() => {
    const q = query(collection(db, "general-chat"), orderBy("timestamp", "asc"), limit(50));
    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const msgs = [];
      querySnapshot.forEach((doc) => {
        msgs.push({ id: doc.id, ...doc.data() });
      });
      setMessages(msgs);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const fetchUsers = async () => {
        const usersCol = collection(db, "users");
        const unsubscribe = onSnapshot(usersCol, (userSnapshot) => {
          const userList = userSnapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() }));
          setOnlineUsers(userList);
        });
        return () => unsubscribe();
    };
    fetchUsers();
  }, []);

  useEffect(() => {
    if (messageFeedRef.current) {
        messageFeedRef.current.scrollTop = messageFeedRef.current.scrollHeight;
    }
  }, [messages]);

  const handleUserClick = (targetUser, position) => { 
    if(user?.uid === targetUser.uid) return;
    setPopover({ visible: true, userData: targetUser, position }); 
  };
  const closePopover = () => { setPopover({ visible: false, userData: null, position: { x: 0, y: 0 } }); };

  const handleAddFriend = async (targetId) => {
    if (!user) return toast.error("Precisa de estar logado para adicionar amigos.");
    if (!targetId || user.uid === targetId) return;
    try {
      const currentUserFriendRef = doc(db, 'users', user.uid, 'friends', targetId);
      const targetUserFriendRef = doc(db, 'users', targetId, 'friends', user.uid);
      await setDoc(currentUserFriendRef, { status: 'pending_sent', since: serverTimestamp() });
      await setDoc(targetUserFriendRef, { status: 'pending_received', since: serverTimestamp() });
      toast.success('Pedido de amizade enviado!');
    } catch (error) {
      console.error("Erro ao adicionar amigo:", error);
      toast.error('Não foi possível enviar o pedido.');
    }
  };

  const handleSetReply = (message) => { setReplyingTo(message); };
  const cancelReply = () => { setReplyingTo(null); };

  const handleReaction = async (messageId, emoji) => {
    if (!user) {
      toast.error("Você precisa de estar logado para reagir.");
      return;
    }
    const messageRef = doc(db, 'general-chat', messageId);
    try {
      const docSnap = await getDoc(messageRef);
      if (!docSnap.exists()) return;

      const messageData = docSnap.data();
      const reactions = messageData.reactions || {};
      const reactorsForEmoji = reactions[emoji] || [];
      const userReactionIndex = reactorsForEmoji.findIndex(reactor => reactor.uid === user.uid);

      if (userReactionIndex > -1) {
        // Se o utilizador já reagiu, remove a reação
        const userReaction = reactorsForEmoji[userReactionIndex];
        await updateDoc(messageRef, { [`reactions.${emoji}`]: arrayRemove(userReaction) });
      } else {
        // Se não, adiciona a reação
        await updateDoc(messageRef, { [`reactions.${emoji}`]: arrayUnion({ uid: user.uid, nickname: user.nickname }) });
      }
    } catch (error) {
      console.error("Erro ao reagir à mensagem:", error);
      toast.error("Não foi possível adicionar a sua reação.");
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (newMessage.trim() === '' || !user) return;
    const messageData = {
      text: newMessage,
      timestamp: serverTimestamp(),
      user: {
        uid: user.uid,
        nickname: user.nickname,
        eloSoloQ: user.eloSoloQ || 'Unranked',
        avatarUrl: user.avatarImageUrl || 'https://i.imgur.com/8c7eFp3.png'
      },
      reactions: {}
    };
    if (replyingTo) {
      messageData.replyingTo = {
        originalMessageId: replyingTo.id,
        originalSenderNickname: replyingTo.user.nickname,
        originalMessageText: replyingTo.text,
      };
    }
    await addDoc(collection(db, "general-chat"), messageData);
    setNewMessage('');
    setReplyingTo(null);
  };

  return (
    <div className="home-page-terminal">
      <Header user={user} />
      <main className="terminal-layout">
        <div className="online-users-panel">
            <h2 className="panel-title">Jogadores Online</h2>
            <div className="user-list">
              {onlineUsers.map(onlineUser => (
                <div className="user-list-item" key={onlineUser.uid} onClick={(e) => {
                  if(user?.uid === onlineUser.uid) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  handleUserClick(onlineUser, { x: rect.right + 5, y: rect.top })
                }}>
                  <img src={onlineUser.avatarImageUrl || 'https://i.imgur.com/8c7eFp3.png'} alt={onlineUser.nickname} />
                  <span>{onlineUser.nickname}</span>
                  <FaCircle className="status-indicator online"/>
                </div>
              ))}
            </div>
        </div>
        <div className="chat-window-terminal">
          <div className="message-feed-terminal" ref={messageFeedRef}>
            <AnimatePresence>
              {messages.map(msg => (
                <ChatMessage 
                  key={msg.id} 
                  message={msg} 
                  currentUser={user}
                  onUserClick={handleUserClick}
                  onReactionClick={handleReaction}
                  onReply={handleSetReply}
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
                <input type="text" className="message-input-terminal" placeholder="Digite a sua mensagem..." value={newMessage} onChange={(e) => setNewMessage(e.target.value)} />
                <button type="submit" className="send-button-terminal"><FaPaperPlane /></button>
              </form> 
            ) : ( 
              <div className="login-prompt-bar">
                <Link to="/login" className="login-prompt-button">Faça login para participar do chat!</Link>
              </div> 
            )}
          </div>
        </div>
      </main>
      <AnimatePresence>
        {popover.visible && (
          <UserPopover user={popover.userData} position={popover.position} onClose={closePopover} onAddFriend={handleAddFriend} />
        )}
      </AnimatePresence>
    </div>
  );
};
export default HomePage;

