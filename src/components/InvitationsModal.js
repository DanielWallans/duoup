import React, { useState, useEffect } from 'react';
import Modal from 'react-modal';
import { toast } from 'react-toastify';
import { FaCheck, FaTimes, FaClock } from 'react-icons/fa';
import { GiBroadsword, GiBowman, GiMagicSwirl, GiVines, GiHeartShield } from 'react-icons/gi';
import '../styles/EditProfileModal.css'; // Reuse existing modal styles
import '../styles/InvitationsModal.css'; // Specific styles for invitations

Modal.setAppElement('#root');

const roleIcons = {
  TOP: <GiBroadsword />, JUNGLE: <GiVines />, MID: <GiMagicSwirl />,
  ADC: <GiBowman />, SUPPORT: <GiHeartShield />,
};

const InvitationsModal = ({ isOpen, onRequestClose, currentUser }) => {
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedRole, setSelectedRole] = useState(null);
  const [inviteToAccept, setInviteToAccept] = useState(null);

  useEffect(() => {
    if (isOpen && currentUser) {
      fetchInvitations();
      setInviteToAccept(null);
      setSelectedRole(null);
    }
  }, [isOpen, currentUser]);

  const fetchInvitations = async () => {
    setLoading(true);
    try {
      const response = await fetch(`http://localhost:4000/api/clash/invitations/${currentUser.uid}`);
      const data = await response.json();
      if (response.ok && data.success) {
        setInvitations(data.invitations);
      } else {
        toast.error('Erro ao carregar convites.');
      }
    } catch (error) {
      console.error("Erro ao buscar convites:", error);
      toast.error('Erro de conexão.');
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptClick = (invite) => {
    setInviteToAccept(invite);
    setSelectedRole(null);
  };

  const confirmAccept = async () => {
    if (!selectedRole) {
      toast.error("Por favor, selecione uma rota.");
      return;
    }
    await handleRespond(inviteToAccept.id, 'accept', selectedRole);
    setInviteToAccept(null);
  };

  const handleRespond = async (invitationId, action, role = null) => {
    try {
      const response = await fetch('http://localhost:4000/api/clash/invitations/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invitationId,
          action,
          role,
          userId: currentUser.uid,
          userNickname: currentUser.nickname,
          userAvatar: currentUser.avatarImageUrl
        }),
      });
      const result = await response.json();
      
      if (response.ok && result.success) {
        toast.success(result.message);
        fetchInvitations(); // Recarrega a lista
        if (action === 'accept') {
            onRequestClose(); // Fecha modal se aceitou (opcional)
        }
      } else {
        toast.error(result.error || 'Erro ao responder convite.');
      }
    } catch (error) {
      console.error("Erro ao responder:", error);
      toast.error('Erro de conexão.');
    }
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onRequestClose={onRequestClose}
      className="edit-profile-modal invitations-modal-content"
      overlayClassName="edit-profile-overlay"
    >
      <div className="modal-header">
        <h2>Convites de Equipa</h2>
        <button onClick={onRequestClose} className="close-button">&times;</button>
      </div>
      
      <div className="modal-body">
        {loading ? (
          <p className="loading-text">Carregando convites...</p>
        ) : invitations.length === 0 ? (
          <p className="no-invites">Você não tem convites pendentes.</p>
        ) : (
          <div className="invitations-list">
            {invitations.map((invite) => (
              <div key={invite.id} className={`invitation-card ${invite.status}`}>
                <div className="invite-header">
                  <h3>{invite.teamName}</h3>
                  <span className="team-tier-badge">Tier {invite.teamTier}</span>
                </div>
                
                <div className="team-members-preview">
                  <h4>Membros:</h4>
                  <div className="members-grid">
                    {invite.teamDetails && invite.teamDetails.vagas && Object.entries(invite.teamDetails.vagas).map(([role, member]) => (
                      <div key={role} className={`member-slot ${member ? 'filled' : 'empty'}`}>
                        <span className="role-icon" title={role}>{roleIcons[role]}</span>
                        {member ? (
                          <span className="member-name">{member.nickname}</span>
                        ) : (
                          <span className="member-placeholder">-</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {inviteToAccept && inviteToAccept.id === invite.id ? (
                  <div className="role-selection-area">
                    <h4>Escolha a sua rota:</h4>
                    <div className="role-options">
                      {invite.teamDetails && invite.teamDetails.vagas && Object.entries(invite.teamDetails.vagas)
                        .filter(([_, member]) => member === null)
                        .map(([role]) => (
                          <button 
                            key={role} 
                            className={`role-option-btn ${selectedRole === role ? 'selected' : ''}`}
                            onClick={() => setSelectedRole(role)}
                          >
                            {roleIcons[role]} {role}
                          </button>
                        ))
                      }
                    </div>
                    <div className="role-selection-actions">
                      <button className="action-btn cancel" onClick={() => setInviteToAccept(null)}>Cancelar</button>
                      <button className="action-btn confirm" onClick={confirmAccept}>Confirmar Entrada</button>
                    </div>
                  </div>
                ) : (
                  <div className="invite-actions">
                    {invite.status !== 'hold' && (
                      <button className="action-btn hold" onClick={() => handleRespond(invite.id, 'hold')}>
                        <FaClock /> Espera
                      </button>
                    )}
                    <button className="action-btn decline" onClick={() => handleRespond(invite.id, 'decline')}>
                      <FaTimes /> Recusar
                    </button>
                    <button className="action-btn accept" onClick={() => handleAcceptClick(invite)}>
                      <FaCheck /> Aceitar
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};

export default InvitationsModal;
