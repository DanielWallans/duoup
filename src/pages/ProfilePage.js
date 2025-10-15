import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { doc, getDoc, updateDoc, increment, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore'; // Importe 'onSnapshot'
import { db } from '../firebase';
import { toast } from 'react-toastify';

import Header from '../components/Header';
import EditProfileModal from '../components/EditProfileModal';
import FeedbackModal from '../components/FeedbackModal';

import { motion, AnimatePresence } from 'framer-motion';
// ADIÇÃO: Ícones em falta para o feedback
import { FaCrown, FaUserFriends, FaBrain, FaHeart, FaExclamationTriangle, FaEdit, FaUserPlus, FaCommentDots, FaFistRaised, FaRunning } from 'react-icons/fa';
import '../styles/ProfilePage.css';

const ProfilePage = ({ user }) => {
  const { userId } = useParams();
  const [profileData, setProfileData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [featuredChampion, setFeaturedChampion] = useState(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);

  const isOwner = user && user.uid === userId;

  // ATUALIZAÇÃO: Usando 'onSnapshot' para ouvir as atualizações em tempo real
  useEffect(() => {
    if (!userId) return;

    setLoading(true);
    const docRef = doc(db, "users", userId);
    
    // onSnapshot "ouve" o documento. Sempre que ele muda (ex: recebe um feedback), este código é executado novamente.
    const unsubscribe = onSnapshot(docRef, (doc) => {
      if (doc.exists()) {
        setProfileData(doc.data());
      } else {
        console.error("Perfil não encontrado.");
        setProfileData(null);
      }
      setLoading(false);
    });

    // Limpa o "ouvinte" ao sair da página para não gastar recursos
    return () => unsubscribe();
  }, [userId]);
  
  useEffect(() => {
    if (profileData?.topChampions?.length > 0) {
      setFeaturedChampion(profileData.topChampions[0]);
    } else { 
      setFeaturedChampion(null); 
    }
  }, [profileData]);

  const handleProfileUpdate = async (updatedData) => {
    if (!isOwner) return;
    const userDocRef = doc(db, 'users', userId);
    try {
      await updateDoc(userDocRef, updatedData);
      setIsEditModalOpen(false);
      toast.success('Perfil atualizado com sucesso!');
    } catch (err) { 
      console.error("Erro ao atualizar o perfil:", err); 
      toast.error('Não foi possível atualizar o perfil.');
    }
  };

  const handleAddFriend = async () => {
    if (!user || isOwner) return;
    try {
      const currentUserFriendRef = doc(db, 'users', user.uid, 'friends', userId);
      const targetUserFriendRef = doc(db, 'users', userId, 'friends', user.uid);
      await setDoc(currentUserFriendRef, { status: 'pending_sent', since: serverTimestamp() });
      await setDoc(targetUserFriendRef, { status: 'pending_received', since: serverTimestamp() });
      toast.success('Pedido de amizade enviado!');
    } catch (error) {
      console.error("Erro ao adicionar amigo:", error);
      toast.error('Não foi possível enviar o pedido.');
    }
  };

  const handleFeedbackSubmit = async (feedbackId) => {
    if (isOwner || !user) {
      toast.error("Você não pode avaliar o seu próprio perfil.");
      return;
    }
    
    const profileRef = doc(db, 'users', userId);
    try {
      await updateDoc(profileRef, {
        [`feedback.${feedbackId}`]: increment(1)
      });
      toast.success("Obrigado pelo seu feedback!");
    } catch (error) {
      console.error("Erro ao enviar feedback:", error);
      toast.error("Não foi possível enviar o seu feedback.");
    }
  };

  if (loading) { return <div className="loading-screen">A carregar perfil...</div>; }
  if (!profileData) { return <div className="error-screen">Perfil não encontrado.</div>; }

  const hasChampions = profileData.topChampions && profileData.topChampions.length > 0;
  const mainChampionSplash = hasChampions && featuredChampion ? featuredChampion.splashUrl : '';
  
  const totalPositive = (profileData.feedback?.bomCompanheiro || 0) + (profileData.feedback?.estrategico || 0) + (profileData.feedback?.jogouMuito || 0);
  const totalNegative = (profileData.feedback?.toxico || 0) + (profileData.feedback?.afk || 0);
  const totalFeedback = totalPositive + totalNegative;
  const reputationPercentage = totalFeedback > 0 ? (totalPositive / totalFeedback) * 100 : 0;

  return (
    <div className="profile-page-wrapper">
      <Header user={user} />
      
      {isOwner && ( 
        <EditProfileModal 
            isOpen={isEditModalOpen} 
            onRequestClose={() => setIsEditModalOpen(false)} 
            userData={profileData}
            onSave={handleProfileUpdate}
            user={user}
        /> 
      )}
      
      {!isOwner && (
        <FeedbackModal 
          isOpen={isFeedbackModalOpen}
          onRequestClose={() => setIsFeedbackModalOpen(false)}
          onFeedbackSubmit={handleFeedbackSubmit}
          targetUserName={profileData.nickname}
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
                <h2>Adicione os seus Campeões</h2>
                {isOwner && <p>Clique em "Editar Perfil" para mostrar a sua maestria.</p>}
              </div>
            </div>
          )}
        </div>
        <motion.div style={{ '--main-champ-bg': `url(${mainChampionSplash})` }} className="panel-data">
          <div className="profile-actions-container">
            {isOwner ? (
              <button onClick={() => setIsEditModalOpen(true)} className="profile-action-button"><FaEdit /> Editar Perfil</button>
            ) : (
              <>
                <button onClick={handleAddFriend} className="profile-action-button add-friend"><FaUserPlus /> Adicionar Amigo</button>
                <button onClick={() => setIsFeedbackModalOpen(true)} className="profile-action-button leave-feedback"><FaCommentDots /> Deixar Feedback</button>
              </>
            )}
          </div>
          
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
            ) : (<p className="placeholder-text-small">Adicione as suas rotas.</p>)}
          </div>
          <div className="data-section bio">
            <h3 className="section-title"><FaUserFriends /> Biografia</h3>
            {profileData.bio ? (<p>{profileData.bio}</p>) : (<p className="placeholder-text-small">Conte sobre o seu estilo de jogo.</p>)}
          </div>
          <div className="data-section reputation">
            <h3 className="section-title"><FaHeart /> Reputação</h3>
            <div className="reputation-bar-container">
              <motion.div className="reputation-bar-positive" animate={{ width: `${reputationPercentage}%` }} transition={{ duration: 1.5, ease: "easeOut" }}></motion.div>
            </div>
            {/* CORREÇÃO: Exibindo todos os 5 tipos de feedback */}
            <div className="feedback-details">
              <div className="feedback-stat"><FaHeart /> Bom Companheiro: <span>{profileData.feedback?.bomCompanheiro || 0}</span></div>
              <div className="feedback-stat"><FaBrain /> Estratégico: <span>{profileData.feedback?.estrategico || 0}</span></div>
              <div className="feedback-stat"><FaFistRaised /> Jogou Muito: <span>{profileData.feedback?.jogouMuito || 0}</span></div>
              <div className="feedback-stat negative"><FaExclamationTriangle /> Tóxico: <span>{profileData.feedback?.toxico || 0}</span></div>
              <div className="feedback-stat negative"><FaRunning /> AFK / Quit: <span>{profileData.feedback?.afk || 0}</span></div>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default ProfilePage;

