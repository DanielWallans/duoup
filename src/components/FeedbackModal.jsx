import React from 'react';
import Modal from 'react-modal';
import { FaHeart, FaBrain, FaFistRaised, FaExclamationTriangle, FaRunning } from 'react-icons/fa';
import '../styles/FeedbackModal.css';

Modal.setAppElement('#root');

const feedbackOptions = [
  { id: 'bomCompanheiro', text: 'Bom Companheiro', icon: <FaHeart />, type: 'positive' },
  { id: 'estrategico', text: 'Estratégico', icon: <FaBrain />, type: 'positive' },
  { id: 'jogouMuito', text: 'Jogou Muito', icon: <FaFistRaised />, type: 'positive' },
  { id: 'toxico', text: 'Tóxico', icon: <FaExclamationTriangle />, type: 'negative' },
  { id: 'afk', text: 'AFK / Quit', icon: <FaRunning />, type: 'negative' },
];

const FeedbackModal = ({ isOpen, onRequestClose, onFeedbackSubmit, targetUserName }) => {
  return (
    <Modal
      isOpen={isOpen}
      onRequestClose={onRequestClose}
      className="feedback-modal"
      overlayClassName="feedback-overlay"
    >
      <div className="feedback-header">
        <h2>Deixar Feedback para <strong>{targetUserName}</strong></h2>
        <button onClick={onRequestClose} className="close-button">&times;</button>
      </div>
      <div className="feedback-options-container">
        {feedbackOptions.map(option => (
          <button 
            key={option.id}
            className={`feedback-button ${option.type}`}
            onClick={() => {
              onFeedbackSubmit(option.id);
              onRequestClose(); // Fecha o modal após o clique
            }}
          >
            <span className="feedback-icon">{option.icon}</span>
            <span className="feedback-text">{option.text}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
};

export default FeedbackModal;