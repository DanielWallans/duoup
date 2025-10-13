import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import Header from '../components/Header';
import ChatMessage from '../components/ChatMessage';
import UserPopover from '../components/UserPopover';
import { motion, AnimatePresence } from 'framer-motion';
import { FaPaperPlane, FaCircle } from 'react-icons/fa';
import '../styles/HomePage.css';

// Importações do Firebase
import { db } from '../firebase';
import { collection, query, onSnapshot, orderBy, addDoc, serverTimestamp, getDocs, limit, doc, setDoc } from 'firebase/firestore';

// Importação do Toastify
import { toast } from 'react-toastify';

const HomePage = ({ user }) => {
  const [messages, setMessages] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const messageFeedRef = useRef(null);
  const [popover, setPopover] = useState({ visible: false, userData: null, position: { x: 0, y: 0 } });

  // ... (useEffect para buscar mensagens e usuários continua o mesmo)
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
        const userSnapshot = await getDocs(usersCol);
        const userList = userSnapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() }));
        setOnlineUsers(userList);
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

  // LÓGICA CORRIGIDA: Agora usa 'toast'
  const handleAddFriend = async (targetId) => {
    if (!user || !targetId || user.uid === targetId) return;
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

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (newMessage.trim() === '' || !user) return;
    await addDoc(collection(db, "general-chat"), {
      text: newMessage,
      timestamp: serverTimestamp(),
      user: {
        uid: user.uid,
        nickname: user.nickname,
        eloSoloQ: user.eloSoloQ || 'Unranked',
        avatarUrl: user.avatarImageUrl || 'https://i.imgur.com/8c7eFp3.png'
      }
    });
    setNewMessage('');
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
                    <ChatMessage key={msg.id} message={msg} currentUser={user} onUserClick={handleUserClick} />
                ))}
            </AnimatePresence>
          </div>
          {user ? (
            <form className="message-input-form-terminal" onSubmit={handleSendMessage}>
              <input type="text" className="message-input-terminal" placeholder="Digite sua mensagem no chat geral..." value={newMessage} onChange={(e) => setNewMessage(e.target.value)} />
              <button type="submit" className="send-button-terminal"><FaPaperPlane /></button>
            </form>
          ) : (
            <div className="login-prompt-bar">
              <Link to="/login" className="login-prompt-button">
                Faça login para participar do chat!
              </Link>
            </div>
          )}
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