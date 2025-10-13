import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth, db } from '../firebase';
import { doc, setDoc } from 'firebase/firestore';
import '../styles/CreateProfile.css'; // Vamos criar este CSS a seguir

const CreateProfile = () => {
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!nickname.trim()) {
      setError('Por favor, escolha um nickname.');
      return;
    }

    setLoading(true);
    const user = auth.currentUser;
    if (user) {
      try {
        const userDocRef = doc(db, 'users', user.uid);
        
        await setDoc(userDocRef, {
          nickname: nickname,
          email: user.email,
          bio: "",
          eloSoloQ: "",
          eloFlex: "",
          roles: [],
          topChampions: [],
          feedback: { gentil: 0, bomCompanheiro: 0, estrategico: 0, toxico: 0, afk: 0 }
        });
        
        navigate('/home');
      } catch (err) {
        console.error("Erro ao salvar perfil:", err);
        setError("Não foi possível salvar seu perfil. Tente novamente.");
        setLoading(false);
      }
    } else {
        setError("Usuário não encontrado. Por favor, faça login novamente.");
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