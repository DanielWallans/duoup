import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { updateMyProfile } from '../api';
import '../styles/CreateProfile.css';

const CreateProfile = ({ user, onSaved }) => {
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (nickname.trim().length < 2) {
      setError('Escolha um nickname com pelo menos 2 caracteres.');
      return;
    }
    setLoading(true);
    try {
      await updateMyProfile(user.uid, { nickname });
      await onSaved?.();
      navigate('/home');
    } catch (err) {
      console.error('Erro ao salvar perfil:', err);
      setError('Não foi possível salvar seu perfil. Tente novamente.');
      setLoading(false);
    }
  };

  return (
    <div className="create-profile-container">
      <div className="create-profile-box">
        <h1>Finalize seu Perfil</h1>
        <p>Escolha um nickname para começar a usar o DuoUp!</p>
        <form onSubmit={handleSaveProfile}>
          <input
            type="text"
            value={nickname}
            maxLength={24}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="Digite seu nickname"
            className="nickname-input"
          />
          <button type="submit" className="save-button" disabled={loading}>
            {loading ? 'Salvando...' : 'Salvar e Entrar'}
          </button>
          {error && <p className="error-message">{error}</p>}
        </form>
      </div>
    </div>
  );
};

export default CreateProfile;
