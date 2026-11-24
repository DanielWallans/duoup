import React from 'react';
import { Link } from 'react-router-dom';
import { FaCircle, FaCheck, FaTimes } from 'react-icons/fa';
import { toast } from 'react-toastify';
import { acceptFriendRequest, removeFriendship, DEFAULT_AVATAR, friendlyError } from '../api';
import '../styles/SocialPanel.css';

// A lista vem do SocialBar (que escuta as amizades em tempo real)
const SocialPanel = ({ user, friends, requests, loading, tab, onTab, onChanged, onUserClick, unread = {} }) => {
  const unreadTotal = Object.values(unread).reduce((a, b) => a + b, 0);
  // quem mandou mensagem não lida aparece primeiro
  const sortedFriends = [...friends].sort((a, b) => (unread[b.uid] || 0) - (unread[a.uid] || 0));
  const handleAccept = async (requester) => {
    try {
      await acceptFriendRequest(user.uid, requester.uid);
      toast.success(`Agora você e ${requester.nickname} são amigos.`);
      onChanged();
    } catch (error) {
      console.error('Erro ao aceitar amizade:', error);
      toast.error(friendlyError(error, 'Não foi possível aceitar o pedido.'));
    }
  };

  const handleDecline = async (requester) => {
    try {
      await removeFriendship(user.uid, requester.uid);
      toast.info('Pedido de amizade recusado.');
      onChanged();
    } catch (error) {
      console.error('Erro ao recusar amizade:', error);
      toast.error('Não foi possível recusar o pedido.');
    }
  };

  return (
    <div className="social-panel-container">
      <div className="panel-tabs">
        <button className={`tab-button ${tab === 'friends' ? 'active' : ''}`} onClick={() => onTab('friends')}>
          Amigos ({friends.length})
          {unreadTotal > 0 && <span className="notification-badge">{unreadTotal > 9 ? '9+' : unreadTotal}</span>}
        </button>
        <button className={`tab-button ${tab === 'requests' ? 'active' : ''} ${requests.length ? 'has-requests' : ''}`} onClick={() => onTab('requests')}>
          Pedidos
          {requests.length > 0 && <span className="notification-badge">{requests.length}</span>}
        </button>
      </div>

      <div className="panel-content">
        {loading ? <p className="empty-list-text">Carregando...</p> : (
          <>
            {tab === 'friends' && (
              <div className="panel-user-list">
                {requests.length > 0 && (
                  <button className="panel-requests-alert" onClick={() => onTab('requests')}>
                    {requests.length === 1 ? `${requests[0].nickname} quer ser seu amigo` : `${requests.length} pedidos de amizade esperando`}
                  </button>
                )}
                {friends.length === 0 ? (<p className="empty-list-text">Você ainda não tem amigos.</p>) : (
                  sortedFriends.map((friend) => {
                    const n = unread[friend.uid] || 0;
                    return (
                      <div className={`panel-user-item ${n ? 'has-unread' : ''}`} key={friend.uid} onClick={() => onUserClick(friend)}>
                        <img src={friend.avatarImageUrl || DEFAULT_AVATAR} alt={friend.nickname} />
                        <div className="panel-user-info">
                          <span>{friend.nickname}</span>
                          {n > 0 && <small className="panel-unread-text">{n === 1 ? '1 mensagem nova' : `${n} mensagens novas`}</small>}
                        </div>
                        {n > 0 ? <span className="panel-unread">{n > 9 ? '9+' : n}</span> : <div className="status-indicator online"><FaCircle /></div>}
                      </div>
                    );
                  })
                )}
              </div>
            )}
            {tab === 'requests' && (
              <div className="panel-user-list">
                {requests.length === 0 ? (<p className="empty-list-text">Nenhum pedido de amizade.</p>) : (
                  requests.map((request) => (
                    <div className="panel-user-item request" key={request.uid}>
                      <Link to={`/profile/${request.uid}`} className="panel-request-person">
                        <img src={request.avatarImageUrl || DEFAULT_AVATAR} alt={request.nickname} />
                        <div className="panel-user-info"><span>{request.nickname}</span></div>
                      </Link>
                      <div className="request-actions">
                        <button className="request-button accept" onClick={() => handleAccept(request)} aria-label={`Aceitar ${request.nickname}`} title="Aceitar"><FaCheck /></button>
                        <button className="request-button decline" onClick={() => handleDecline(request)} aria-label={`Recusar ${request.nickname}`} title="Recusar"><FaTimes /></button>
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
