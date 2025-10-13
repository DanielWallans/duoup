import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { doc, getDoc, updateDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { toast } from 'react-toastify';

import EditProfileModal from '../components/EditProfileModal';
import Header from '../components/Header';
import { motion, AnimatePresence } from 'framer-motion';
import { FaCrown, FaUserFriends, FaBrain, FaHeart, FaExclamationTriangle, FaEdit, FaUserPlus } from 'react-icons/fa';
import '../styles/ProfilePage.css';

const ProfilePage = ({ user }) => {
  const { userId } = useParams();
  const [profileData, setProfileData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [featuredChampion, setFeaturedChampion] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  // Condição para saber se o usuário logado é o dono do perfil
  const isOwner = user && user.uid === userId;

  // Busca os dados do perfil do Firestore
  useEffect(() => {
    const fetchProfileData = async () => {
      setLoading(true);
      try {
        const docRef = doc(db, 'users', userId);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setProfileData(docSnap.data());
        }
      } catch (err) {
        console.error("Erro ao buscar dados do perfil:", err);
        toast.error("Não foi possível carregar o perfil.");
      } 
      finally { 
        setLoading(false); 
      }
    };
    if (userId) fetchProfileData();
  }, [userId]);

  // Define o campeão em destaque
  useEffect(() => {
    if (profileData?.topChampions?.length > 0) {
      setFeaturedChampion(profileData.topChampions[0]);
    } else { 
      setFeaturedChampion(null); 
    }
  }, [profileData]);

  // Função para salvar as edições do perfil
  const handleProfileUpdate = async (updatedData) => {
    if (!isOwner) return;
    const userDocRef = doc(db, 'users', userId);
    try {
      await updateDoc(userDocRef, updatedData);
      setProfileData(prevData => ({ ...prevData, ...updatedData }));
      setIsModalOpen(false);
      toast.success('Perfil atualizado com sucesso!');
    } catch (err) { 
      console.error("Erro ao atualizar o perfil:", err); 
      toast.error('Não foi possível atualizar o perfil.');
    }
  };

  // Função para enviar pedido de amizade
  const handleAddFriend = async () => {
    if (!user || !userId || user.uid === userId) return;
    try {
      const currentUserFriendRef = doc(db, 'users', user.uid, 'friends', userId);
      const targetUserFriendRef = doc(db, 'users', userId, 'friends', user.uid);
      await setDoc(currentUserFriendRef, { status: 'pending_sent', since: serverTimestamp() });
      await setDoc(targetUserFriendRef, { status: 'pending_received', since: serverTimestamp() });
      toast.success('Pedido de amizade enviado!');
    } catch (error) {
      console.error("Erro ao adicionar amigo:", error);
      toast.error('Não foi possível enviar o pedido de amizade.');
    }
  };

  if (loading) { return <div className="loading-screen">Carregando perfil...</div>; }
  if (!profileData) { return <div className="error-screen">Perfil não encontrado.</div>; }

  // Variáveis para renderização condicional
  const hasChampions = profileData.topChampions && profileData.topChampions.length > 0;
  const mainChampionSplash = hasChampions ? profileData.topChampions[0].splashUrl : '';
  const totalPositive = (profileData.feedback?.gentil || 0) + (profileData.feedback?.bomCompanheiro || 0) + (profileData.feedback?.estrategico || 0);
  const totalNegative = (profileData.feedback?.toxico || 0) + (profileData.feedback?.afk || 0);
  const totalFeedback = totalPositive + totalNegative;
  const reputationPercentage = totalFeedback > 0 ? (totalPositive / totalFeedback) * 100 : 0;

  return (
    <div className="profile-page-wrapper">
      <Header user={user} />
      {isOwner && (
        <EditProfileModal 
          isOpen={isModalOpen} 
          onRequestClose={() => setIsModalOpen(false)} 
          userData={profileData} 
          onSave={handleProfileUpdate} 
          user={user} 
        />
      )}
      <div className="profile-hud">
        <div className="background-overlay"></div>
        <div className="panel-champions">
          {hasChampions && featuredChampion ? (
            <>
              <AnimatePresence mode="wait">
                <motion.div key={featuredChampion.name} className="featured-champion" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <div className="champion-splash" style={{ backgroundImage: `url(${featuredChampion.splashUrl})` }}></div>
                  <div className="champion-vignette"></div>
                  <div className="champion-info-main">
                    <div className="mastery-display">
                      <img src={`https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/content/src/leagueclient/mastery/crest_emblem_${featuredChampion.masteryLevel}.png`} alt={`Maestria ${featuredChampion.masteryLevel}`} className="mastery-crest" onError={(e) => { e.target.style.display = 'none'; }} />
                      <div className="mastery-details">
                        <span className="mastery-level-main">Maestria {featuredChampion.masteryLevel}</span>
                        <span className="mastery-points-main">{featuredChampion.masteryPoints > 0 ? featuredChampion.masteryPoints.toLocaleString('pt-BR') + ' Pontos' : ''}</span>
                      </div>
                    </div>
                    <h2 className="champion-name-main">{featuredChampion.name}</h2>
                  </div>
                </motion.div>
              </AnimatePresence>
              <div className="champion-selection">
                {profileData.topChampions.map(champ => (
                  <div key={champ.name} className={`champion-selector ${featuredChampion.name === champ.name ? 'active' : ''}`} onMouseEnter={() => setFeaturedChampion(champ)} style={{ backgroundImage: `url(${champ.iconUrl})` }}>
                    <div className="selector-overlay"></div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="placeholder-container">
              <div className="placeholder-text">
                <h2>Adicione seus Campeões</h2>
                {isOwner && <p>Clique em "Editar Perfil" para mostrar sua maestria.</p>}
              </div>
            </div>
          )}
        </div>
        <motion.div style={{ '--main-champ-bg': `url(${mainChampionSplash})` }} className="panel-data">
          {isOwner ? (
            <button onClick={() => setIsModalOpen(true)} className="edit-profile-button"><FaEdit /> Editar Perfil</button>
          ) : (
            <button onClick={handleAddFriend} className="edit-profile-button add-friend">
              <FaUserPlus /> Adicionar Amigo
            </button>
          )}
          <div className="data-header">
            <div className="avatar-hex">
              <img src={profileData.avatarImageUrl || 'https://i.imgur.com/8c7eFp3.png'} alt="Avatar" />
            </div>
            <div className="header-info">
              <h1 className="nickname">{profileData.nickname}</h1>
              <div className="elo-container">
                <div className="elo-display solo"><span>SoloQ:</span> {profileData.eloSoloQ || 'Unranked'}</div>
                <div className="elo-display flex"><span>Flex:</span> {profileData.eloFlex || 'Unranked'}</div>
              </div>
            </div>
          </div>
          <div className="data-section roles">
            <h3 className="section-title"><FaCrown /> Rotas</h3>
            {profileData.roles && profileData.roles.primary ? (
              <div className="roles-display-container">
                <div className="role-display-item primary"><span>{profileData.roles.primary}</span></div>
                {profileData.roles.secondary && (<div className="role-display-item secondary"><span>{profileData.roles.secondary}</span></div>)}
              </div>
            ) : (<p className="placeholder-text-small">Adicione suas rotas.</p>)}
          </div>
          <div className="data-section bio">
            <h3 className="section-title"><FaUserFriends /> Biografia</h3>
            {profileData.bio ? (<p>{profileData.bio}</p>) : (<p className="placeholder-text-small">Conte sobre seu estilo de jogo.</p>)}
          </div>
          <div className="data-section reputation">
            <h3 className="section-title"><FaHeart /> Reputação</h3>
            <div className="reputation-bar-container">
              <motion.div className="reputation-bar-positive" initial={{ width: 0 }} animate={{ width: `${reputationPercentage}%` }} transition={{ duration: 1.5, ease: "easeOut", delay: 1 }}></motion.div>
            </div>
            <div className="feedback-details">
              <div className="feedback-stat"><FaBrain /> Estratégico: <span>{profileData.feedback?.estrategico || 0}</span></div>
              <div className="feedback-stat"><FaUserFriends /> Bom Companheiro: <span>{profileData.feedback?.bomCompanheiro || 0}</span></div>
              <div className="feedback-stat"><FaExclamationTriangle /> Tóxico: <span className="negative">{profileData.feedback?.toxico || 0}</span></div>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default ProfilePage;

