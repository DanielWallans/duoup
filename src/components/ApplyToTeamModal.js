import React, { useState, useEffect } from 'react';
import Modal from 'react-modal';
import { motion } from 'framer-motion';
import { GiBroadsword, GiBowman, GiMagicSwirl, GiVines, GiHeartShield } from 'react-icons/gi';
import { toast } from 'react-toastify';
import '../styles/ApplyToTeamModal.css';

Modal.setAppElement('#root');

const roleIcons = {
  TOP: <GiBroadsword />, JUNGLE: <GiVines />, MID: <GiMagicSwirl />,
  ADC: <GiBowman />, SUPPORT: <GiHeartShield />,
};

const ApplyToTeamModal = ({ isOpen, onRequestClose, teamData, onApply }) => {
  const [selectedRole, setSelectedRole] = useState('');
  
  // Garante que o estado é limpo quando o modal abre
  useEffect(() => {
    if (isOpen) {
      setSelectedRole('');
    }
  }, [isOpen]);

  if (!teamData) return null;

  const openRoles = Object.keys(teamData.vagas).filter(role => teamData.vagas[role] === null);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!selectedRole) {
      toast.warn('Por favor, selecione uma vaga para a qual se quer candidatar.');
      return;
    }
    onApply(teamData.id, selectedRole);
  };

  return (
    <Modal
      isOpen={isOpen}
      onRequestClose={onRequestClose}
      className="edit-profile-modal" // Reutiliza a base do modal
      overlayClassName="edit-profile-overlay"
    >
      <div className="modal-header">
        <h2>Candidatar-se para <strong>{teamData.name}</strong></h2>
        <button onClick={onRequestClose} className="close-button">&times;</button>
      </div>
      <form onSubmit={handleSubmit} className="modal-form">
        <div className="form-group">
          <label>Escolha uma das vagas abertas:</label>
          <div className="roles-apply-grid">
            {openRoles.map(role => (
              <motion.div
                key={role}
                className={`role-apply-card ${selectedRole === role ? 'selected' : ''}`}
                onClick={() => setSelectedRole(role)}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <div className="role-apply-icon">{roleIcons[role]}</div>
                <div className="role-apply-name">{role}</div>
              </motion.div>
            ))}
          </div>
        </div>
        <div className="modal-actions">
          <button type="button" onClick={onRequestClose} className="button-secondary">Cancelar</button>
          {openRoles.length > 0 && (
            <button type="submit" className="button-primary">Enviar Candidatura</button>
          )}
        </div>
      </form>
    </Modal>
  );
};

export default ApplyToTeamModal;