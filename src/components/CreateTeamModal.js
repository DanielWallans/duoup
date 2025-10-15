import React, { useState } from 'react';
import Modal from 'react-modal';
import { toast } from 'react-toastify';
import '../styles/EditProfileModal.css';

Modal.setAppElement('#root');

const roles = ["TOP", "JUNGLE", "MID", "ADC", "SUPPORT"];
const tiers = ["I", "II", "III", "IV"];

const CreateTeamModal = ({ isOpen, onRequestClose, onSave, user }) => {
  const [teamName, setTeamName] = useState('');
  const [teamTier, setTeamTier] = useState('IV');
  const [captainRole, setCaptainRole] = useState('MID');

  const handleSave = (e) => {
    e.preventDefault();
    if (!teamName.trim()) {
      toast.warn("Por favor, dê um nome à sua equipa.");
      return;
    }

    // Cria a estrutura de vagas, com todas nulas exceto a do capitão
    const vagas = { TOP: null, JUNGLE: null, MID: null, ADC: null, SUPPORT: null };
    if (user) {
      vagas[captainRole] = {
        uid: user.uid,
        nickname: user.nickname,
        avatarImageUrl: user.avatarImageUrl || ''
      };
    }

    onSave({
      name: teamName,
      tier: teamTier,
      captainRole: captainRole,
      vagas: vagas,
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onRequestClose={onRequestClose}
      className="edit-profile-modal"
      overlayClassName="edit-profile-overlay"
    >
      <div className="modal-header">
        <h2>Criar a Minha Equipa do Clash</h2>
        <button onClick={onRequestClose} className="close-button">&times;</button>
      </div>
      <form onSubmit={handleSave} className="modal-form">
        <div className="form-group">
          <label htmlFor="teamName">Nome da Equipa</label>
          <input id="teamName" type="text" value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder="Ex: Dragões de Ionia" />
        </div>

        <div className="form-row">
            <div className="form-group">
              <label htmlFor="teamTier">Tier da Equipa</label>
              <select id="teamTier" value={teamTier} onChange={(e) => setTeamTier(e.target.value)}>
                {tiers.map(t => <option key={t} value={t}>Tier {t}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="captainRole">A Minha Rota</label>
              <select id="captainRole" value={captainRole} onChange={(e) => setCaptainRole(e.target.value)}>
                {roles.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
        </div>

        <div className="modal-actions">
          <button type="button" onClick={onRequestClose} className="button-secondary">Cancelar</button>
          <button type="submit" className="button-primary">Criar Equipa</button>
        </div>
      </form>
    </Modal>
  );
};

export default CreateTeamModal;