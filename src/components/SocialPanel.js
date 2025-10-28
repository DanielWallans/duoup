import React, { useState, useEffect } from 'react';
import { FaCircle, FaCheck, FaTimes } from 'react-icons/fa';
import { db, auth } from '../firebase';
import { collection, onSnapshot, query, doc, getDoc } from 'firebase/firestore';
import { toast } from 'react-toastify';
import '../styles/SocialPanel.css';

const SocialPanel = ({ user, onUserClick }) => {
  const [activeTab, setActiveTab] = useState('friends');
  const [friends, setFriends] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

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
    }, (error) => {
        console.error("Erro ao buscar lista de amigos:", error);
        setLoading(false);
    });
    return () => unsubscribe();
  }, [user]);

  const handleAccept = async (requesterId) => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    try {
      const response = await fetch('http://localhost:4000/api/friends/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentUserUid: currentUser.uid,
          requesterId: requesterId,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      toast.success(data.message);
    } catch (error) {
      console.error("Erro ao aceitar amizade:", error);
      toast.error("Não foi possível aceitar o pedido.");
    }
  };

  const handleDecline = async (requesterId) => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    try {
      const response = await fetch('http://localhost:4000/api/friends/decline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentUserUid: currentUser.uid,
          requesterId: requesterId,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      toast.info(data.message);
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