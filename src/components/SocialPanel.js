import React, { useState, useEffect } from 'react';
import { FaCircle, FaCheck, FaTimes } from 'react-icons/fa';
import { db } from '../firebase';
import { collection, onSnapshot, query, doc, getDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { toast } from 'react-toastify';
import '../styles/SocialPanel.css';

const SocialPanel = ({ user, onUserClick }) => {
  const [activeTab, setActiveTab] = useState('friends');
  const [friends, setFriends] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  // Efeito para "ouvir" a lista de amigos e pedidos em tempo real
  useEffect(() => {
    if (!user) return;

    setLoading(true);
    const friendsQuery = query(collection(db, 'users', user.uid, 'friends'));

    const unsubscribe = onSnapshot(friendsQuery, async (snapshot) => {
      const friendsData = [];
      const requestsData = [];

      const promises = snapshot.docs.map(async (friendDoc) => {
        const friendId = friendDoc.id;
        const friendStatus = friendDoc.data().status;
        const userProfileRef = doc(db, 'users', friendId);
        const userProfileSnap = await getDoc(userProfileRef);

        if (userProfileSnap.exists()) {
          const friendProfile = { uid: friendId, ...userProfileSnap.data() };
          
          if (friendStatus === 'pending_received') {
            requestsData.push(friendProfile);
          } else if (friendStatus === 'friends') {
            friendsData.push(friendProfile);
          }
        }
      });
      await Promise.all(promises);
      setFriends(friendsData);
      setRequests(requestsData);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  // FUNÇÃO ATUALIZADA: para aceitar um pedido de amizade
  const handleAccept = async (requesterId) => {
    try {
      const currentUserFriendRef = doc(db, 'users', user.uid, 'friends', requesterId);
      const requesterFriendRef = doc(db, 'users', requesterId, 'friends', user.uid);
      // Atualiza o status de ambos para 'friends'
      await updateDoc(currentUserFriendRef, { status: 'friends' });
      await updateDoc(requesterFriendRef, { status: 'friends' });
      toast.success("Pedido de amizade aceite!");
    } catch (error) {
      console.error("Erro ao aceitar amizade:", error);
      toast.error("Não foi possível aceitar o pedido.");
    }
  };

  // FUNÇÃO ATUALIZADA: para recusar/remover um pedido de amizade
  const handleDecline = async (requesterId) => {
    try {
      const currentUserFriendRef = doc(db, 'users', user.uid, 'friends', requesterId);
      const requesterFriendRef = doc(db, 'users', requesterId, 'friends', user.uid);
      // Apaga a relação de amizade para ambos os utilizadores
      await deleteDoc(currentUserFriendRef);
      await deleteDoc(requesterFriendRef);
      toast.info("Pedido de amizade recusado.");
    } catch (error) {
      console.error("Erro ao recusar amizade:", error);
      toast.error("Não foi possível recusar o pedido.");
    }
  };

  return (
    <div className="social-panel-container">
      <div className="panel-tabs">
        <button 
          className={`tab-button ${activeTab === 'friends' ? 'active' : ''}`}
          onClick={() => setActiveTab('friends')}
        >
          Amigos ({friends.length})
        </button>
        <button 
          className={`tab-button ${activeTab === 'requests' ? 'active' : ''}`}
          onClick={() => setActiveTab('requests')}
        >
          Pedidos
          {requests.length > 0 && <span className="notification-badge">{requests.length}</span>}
        </button>
      </div>

      <div className="panel-content">
        {loading ? <p className="empty-list-text">A carregar...</p> : (
          <>
            {activeTab === 'friends' && (
              <div className="panel-user-list">
                {friends.length === 0 ? (<p className="empty-list-text">Ainda não tem amigos.</p>) : (
                  friends.map(friend => (
                    <div className="panel-user-item" key={friend.uid} onClick={() => onUserClick(friend)}>
                      <img src={friend.avatarImageUrl || 'https://i.imgur.com/8c7eFp3.png'} alt={friend.nickname} />
                      <div className="panel-user-info">
                        <span>{friend.nickname}</span>
                        {/* Status (online/offline) será uma funcionalidade futura */}
                        <div className={`status-indicator online`}><FaCircle /></div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
            {activeTab === 'requests' && (
              <div className="panel-user-list">
                 {requests.length === 0 ? (<p className="empty-list-text">Nenhum pedido de amizade.</p>) : (
                  requests.map(request => (
                    <div className="panel-user-item request" key={request.uid}>
                      <img src={request.avatarImageUrl || 'https://i.imgur.com/8c7eFp3.png'} alt={request.nickname} />
                      <div className="panel-user-info"><span>{request.nickname}</span></div>
                      <div className="request-actions">
                        <button className="request-button accept" onClick={() => handleAccept(request.uid)}><FaCheck /></button>
                        <button className="request-button decline" onClick={() => handleDecline(request.uid)}><FaTimes /></button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default SocialPanel;
