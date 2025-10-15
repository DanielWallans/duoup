import React, { useState, useEffect } from 'react';
import Modal from 'react-modal';
import { db } from '../firebase';
import { collection, onSnapshot, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { toast } from 'react-toastify';
import { GiBroadsword, GiBowman, GiMagicSwirl, GiVines, GiHeartShield } from 'react-icons/gi';
import { FaCrown, FaUserPlus, FaEdit, FaTrash, FaCheck, FaTimes } from 'react-icons/fa';
import '../styles/EditProfileModal.css';
import '../styles/ClashPage.css';

Modal.setAppElement('#root');

const roleIcons = {
  TOP: <GiBroadsword />, JUNGLE: <GiVines />, MID: <GiMagicSwirl />,
  ADC: <GiBowman />, SUPPORT: <GiHeartShield />,
};

const TeamViewModal = ({ isOpen, onRequestClose, teamData, currentUser, onApplyClick, onEdit, onDelete }) => {
  const [activeTab, setActiveTab] = useState('composition');
  const [applicants, setApplicants] = useState([]);
  const [loadingApplicants, setLoadingApplicants] = useState(true);

  const isCaptain = currentUser && teamData && currentUser.uid === teamData.captainId;

  useEffect(() => {
    if (isOpen) { setActiveTab('composition'); }
    if (isOpen && isCaptain && teamData) {
      setLoadingApplicants(true);
      const applicantsQuery = collection(db, 'clashTeams', teamData.id, 'applicants');
      const unsubscribe = onSnapshot(applicantsQuery, (snapshot) => {
        const applicantsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setApplicants(applicantsData);
        setLoadingApplicants(false);
      }, (error) => {
        console.error("Erro ao buscar candidaturas:", error);
        setLoadingApplicants(false);
      });
      return () => unsubscribe();
    } else {
      setLoadingApplicants(false);
    }
  }, [isOpen, isCaptain, teamData]);
  
  if (!teamData) return null;

  const handleDelete = () => {
    if (window.confirm(`Tem a certeza que quer apagar a equipa "${teamData.name}"?`)) {
      onDelete(teamData.id);
    }
  };

  const handleAcceptApplicant = async (applicant) => {
    const teamRef = doc(db, 'clashTeams', teamData.id);
    const applicantRef = doc(db, 'clashTeams', teamData.id, 'applicants', applicant.id);
    if (teamData.vagas[applicant.appliedRole] !== null) {
      toast.error(`A vaga de ${applicant.appliedRole} já foi preenchida!`);
      return;
    }
    try {
      await updateDoc(teamRef, {
        [`vagas.${applicant.appliedRole}`]: {
          uid: applicant.uid,
          nickname: applicant.nickname,
          avatarImageUrl: applicant.avatarImageUrl
        }
      });
      await deleteDoc(applicantRef);
      toast.success(`${applicant.nickname} foi adicionado à equipa!`);
    } catch (error) {
      console.error("Erro ao aceitar candidato:", error);
      toast.error("Não foi possível adicionar o jogador.");
    }
  };
  
  const handleDeclineApplicant = async (applicantId) => {
    try {
      const applicantRef = doc(db, 'clashTeams', teamData.id, 'applicants', applicantId);
      await deleteDoc(applicantRef);
      toast.info("Candidatura recusada.");
    } catch (error) {
      console.error("Erro ao recusar candidato:", error);
      toast.error("Não foi possível recusar a candidatura.");
    }
  };

  return (
    <Modal isOpen={isOpen} onRequestClose={onRequestClose} className="edit-profile-modal team-view-modal" overlayClassName="edit-profile-overlay">
      <div className="modal-header">
        <div className="team-view-header-title">
          <h2>{teamData.name}</h2>
          <span className="team-tier-modal">Tier {teamData.tier}</span>
        </div>
        <button onClick={onRequestClose} className="close-button">&times;</button>
      </div>
      <div className="modal-form">
        {isCaptain && (
          <div className="modal-tabs">
            <button className={activeTab === 'composition' ? 'active' : ''} onClick={() => setActiveTab('composition')}>Composição</button>
            <button className={activeTab === 'applicants' ? 'active' : ''} onClick={() => setActiveTab('applicants')}>
              Solicitações
              {applicants.length > 0 && <span className="notification-badge">{applicants.length}</span>}
            </button>
          </div>
        )}
        {(activeTab === 'composition' || !isCaptain) && (
          <>
            <div className="team-view-captain-info">
              <FaCrown /> Capitão: <strong>{teamData.captainNickname}</strong>
            </div>
            <h4>Composição da Equipa</h4>
            <div className="team-composition-grid">
              {Object.entries(roleIcons).map(([role, icon]) => {
                const slotData = teamData.vagas[role];
                const isFilled = slotData !== null;
                return (
                  <div key={role} className={`player-slot ${isFilled ? 'filled' : 'open'}`}>
                    <div className="player-slot-role">{icon}<span>{role}</span></div>
                    <div className="player-slot-info">
                      {isFilled ? (
                        <>
                          <img src={slotData.avatarImageUrl || 'https-i.imgur.com/8c7eFp3.png'} alt={slotData.nickname} className="player-slot-avatar"/>
                          <span className="player-slot-name">
                            {slotData.nickname}
                            {slotData.uid === teamData.captainId && <span className="captain-tag"> (Capitão)</span>}
                          </span>
                        </>
                      ) : (
                        <span className="player-slot-name vacant">Vaga Aberta</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
        {activeTab === 'applicants' && isCaptain && (
          <div className="applicants-list">
            {loadingApplicants ? <p className="empty-list-text">A carregar...</p> : applicants.length === 0 ? <p className="empty-list-text">Nenhuma solicitação no momento.</p> : (
              applicants.map(applicant => (
                <div key={applicant.uid} className="applicant-item">
                  <img src={applicant.avatarImageUrl || 'https-i.imgur.com/8c7eFp3.png'} alt={applicant.nickname} />
                  <div className="applicant-info">
                    <strong>{applicant.nickname}</strong>
                    <span>{applicant.eloSoloQ || 'Unranked'} - Vaga: {applicant.appliedRole}</span>
                  </div>
                  <div className="applicant-actions">
                    <button className="request-button accept" onClick={() => handleAcceptApplicant(applicant)}><FaCheck /></button>
                    <button className="request-button decline" onClick={() => handleDeclineApplicant(applicant.id)}><FaTimes /></button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
        <div className="modal-actions">
          {isCaptain ? (
            <div className="captain-actions">
              <button type="button" className="button-secondary" onClick={() => onEdit(teamData)}><FaEdit /> Editar Equipa</button>
              <button type="button" className="button-danger" onClick={handleDelete}><FaTrash /> Apagar Equipa</button>
            </div>
          ) : (
            <button type="button" className="button-primary apply-button" onClick={() => onApplyClick(teamData)}>
              <FaUserPlus /> Pedir para Entrar
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default TeamViewModal;