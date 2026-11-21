import React, { useState, useEffect, useCallback } from 'react';
import { FaCircle, FaCheck, FaTimes } from 'react-icons/fa';
import { toast } from 'react-toastify';
import { supabase } from '../supabase';
import { getFriendships, acceptFriendRequest, removeFriendship, DEFAULT_AVATAR } from '../api';
import '../styles/SocialPanel.css';

const SocialPanel = ({ user, onUserClick }) => {
  const [activeTab, setActiveTab] = useState('friends');
  const [friends, setFriends] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await getFriendships(user.uid);
      setFriends(data.friends);
      setRequests(data.requests);
    } catch (error) {
      console.error('Erro ao buscar lista de amigos:', error);
    } finally {
      setLoading(false);
    }
  }, [user.uid]);

  useEffect(() => {
    load();
    // Tempo real: qualquer mudança em amizades que eu possa ver recarrega a lista
    const channel = supabase
      .channel(`friendships-${user.uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, load)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [load, user.uid]);

  const handleAccept = async (requesterId) => {
    try {
      await acceptFriendRequest(user.uid, requesterId);
      toast.success('Pedido de amizade aceito!');
      load();
    } catch (error) {
      console.error('Erro ao aceitar amizade:', error);
      toast.error('Não foi possível aceitar o pedido.');
    }
  };

  const handleDecline = async (requesterId) => {
    try {
      await removeFriendship(user.uid, requesterId);
      toast.info('Pedido de amizade recusado.');
      load();
    } catch (error) {
      console.error('Erro ao recusar amizade:', error);
      toast.error('Não foi possível recusar o pedido.');
    }
  };

  return (
    <div className="social-panel-container">
      <div className="panel-tabs">
        <button className={`tab-button ${activeTab === 'friends' ? 'active' : ''}`} onClick={() => setActiveTab('friends')}>
          Amigos ({friends.length})
        </button>
        <button className={`tab-button ${activeTab === 'requests' ? 'active' : ''}`} onClick={() => setActiveTab('requests')}>
          Pedidos
          {requests.length > 0 && <span className="notification-badge">{requests.length}</span>}
        </button>
      </div>

      <div className="panel-content">
        {loading ? <p className="empty-list-text">Carregando...</p> : (
          <>
            {activeTab === 'friends' && (
              <div className="panel-user-list">
                {friends.length === 0 ? (<p className="empty-list-text">Você ainda não tem amigos.</p>) : (
                  friends.map(friend => (
                    <div className="panel-user-item" key={friend.uid} onClick={() => onUserClick(friend)}>
                      <img src={friend.avatarImageUrl || DEFAULT_AVATAR} alt={friend.nickname} />
                      <div className="panel-user-info">
                        <span>{friend.nickname}</span>
                        <div className="status-indicator online"><FaCircle /></div>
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
                      <img src={request.avatarImageUrl || DEFAULT_AVATAR} alt={request.nickname} />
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
