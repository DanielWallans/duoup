import React, { useState, useEffect } from 'react';
import Header from '../components/Header';
import CreateTeamModal from '../components/CreateTeamModal';
import TeamViewModal from '../components/TeamViewModal';
import ApplyToTeamModal from '../components/ApplyToTeamModal';
import { FaPlus, FaUser } from 'react-icons/fa';
import { GiBroadsword, GiBowman, GiMagicSwirl, GiVines, GiHeartShield } from 'react-icons/gi';
import { motion } from 'framer-motion';
import '../styles/ClashPage.css';

import { db } from '../firebase';
import { collection, onSnapshot, addDoc, serverTimestamp, query, orderBy, where, getDocs, doc, deleteDoc, setDoc } from 'firebase/firestore';
import { toast } from 'react-toastify';

const roleIcons = {
  TOP: <GiBroadsword />, JUNGLE: <GiVines />, MID: <GiMagicSwirl />,
  ADC: <GiBowman />, SUPPORT: <GiHeartShield />,
};
const rolesOrder = ["TOP", "JUNGLE", "MID", "ADC", "SUPPORT"];

const ClashPage = ({ user }) => {
  const [teams, setTeams] = useState([]);
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isCreateModalOpen, setCreateModalOpen] = useState(false);
  const [isViewModalOpen, setViewModalOpen] = useState(false);
  const [isApplyModalOpen, setApplyModalOpen] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [viewMode, setViewMode] = useState('teams');
  const [timeLeft, setTimeLeft] = useState({});

  useEffect(() => {
    setLoading(true);
    const teamsQuery = query(collection(db, 'clashTeams'), orderBy('createdAt', 'desc'));
    const playersQuery = query(collection(db, 'clashPlayers'), orderBy('createdAt', 'desc'));
    const unsubTeams = onSnapshot(teamsQuery, (snapshot) => {
      setTeams(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      setLoading(false);
    });
    const unsubPlayers = onSnapshot(playersQuery, (snapshot) => {
      setPlayers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
    return () => { unsubTeams(); unsubPlayers(); };
  }, []);

  useEffect(() => {
    const calculateTimeLeft = () => {
      const clashDate = new Date('2025-10-18T19:00:00');
      const difference = +clashDate - +new Date();
      let timeLeft = {};
      if (difference > 0) {
        timeLeft = {
          dias: Math.floor(difference / (1000 * 60 * 60 * 24)),
          horas: Math.floor((difference / (1000 * 60 * 60)) % 24),
          minutos: Math.floor((difference / 1000 / 60) % 60),
        };
      }
      return timeLeft;
    };
    const timer = setInterval(() => { setTimeLeft(calculateTimeLeft()); }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleCreateTeam = async (teamData) => {
    if (!user) return toast.error("Você precisa de estar logado para criar uma equipa.");
    try {
      await addDoc(collection(db, 'clashTeams'), {
        ...teamData, captainId: user.uid, captainNickname: user.nickname,
        captainAvatarUrl: user.avatarImageUrl || '', createdAt: serverTimestamp(),
      });
      toast.success("A sua equipa foi listada com sucesso!");
      setCreateModalOpen(false);
    } catch (error) { toast.error("Não foi possível listar a sua equipa."); }
  };

  const handleListPlayer = async () => {
    if (!user) return toast.error("Você precisa de estar logado para se listar.");
    try {
      const playerQuery = query(collection(db, 'clashPlayers'), where("uid", "==", user.uid));
      const querySnapshot = await getDocs(playerQuery);
      if (!querySnapshot.empty) {
        toast.info("Você já está listado como jogador disponível.");
        return;
      }
      await addDoc(collection(db, 'clashPlayers'), {
        uid: user.uid, nickname: user.nickname, avatarImageUrl: user.avatarImageUrl,
        eloSoloQ: user.eloSoloQ, roles: user.roles, createdAt: serverTimestamp(),
      });
      toast.success("Você foi listado como jogador disponível!");
    } catch (error) { toast.error("Não foi possível listar o seu perfil."); }
  };

  const openViewModal = (team) => { setSelectedTeam(team); setViewModalOpen(true); };
  const openApplyModal = (team) => { setSelectedTeam(team); setViewModalOpen(false); setApplyModalOpen(true); };
  const handleApplySubmit = async (teamId, role) => {
    if (!user) return toast.error("Você precisa de estar logado para se candidatar.");
    const applicationRef = doc(db, 'clashTeams', teamId, 'applicants', user.uid);
    try {
      await setDoc(applicationRef, {
        uid: user.uid, nickname: user.nickname, avatarImageUrl: user.avatarImageUrl,
        eloSoloQ: user.eloSoloQ, appliedRole: role, status: 'pending', createdAt: serverTimestamp(),
      });
      setApplyModalOpen(false);
      toast.success(`Candidatura para a vaga de ${role} enviada!`);
    } catch (error) { toast.error("Não foi possível enviar a sua candidatura."); }
  };

  const handleDeleteTeam = async (teamId) => {
    try {
      await deleteDoc(doc(db, "clashTeams", teamId));
      toast.success("A equipa foi apagada com sucesso.");
      setViewModalOpen(false);
    } catch (error) { toast.error("Não foi possível apagar a equipa."); }
  };

  const handleEditTeam = (teamData) => {
    toast.info("A funcionalidade de edição será implementada em breve!");
    setViewModalOpen(false);
  };

  return (
    <div className="clash-page-container">
      <Header user={user} />
      <CreateTeamModal isOpen={isCreateModalOpen} onRequestClose={() => setCreateModalOpen(false)} onSave={handleCreateTeam} user={user} />
      <TeamViewModal 
        isOpen={isViewModalOpen} 
        onRequestClose={() => setViewModalOpen(false)} 
        teamData={selectedTeam}
        currentUser={user}
        onApplyClick={openApplyModal}
        onEdit={handleEditTeam}
        onDelete={handleDeleteTeam}
      />
      <ApplyToTeamModal 
        isOpen={isApplyModalOpen} 
        onRequestClose={() => setApplyModalOpen(false)} 
        teamData={selectedTeam} 
        onApply={handleApplySubmit} 
      />
      <main className="clash-main-content">
        <div className="clash-header">
          <div className="clash-title">
            <h1>Central de Recrutamento do Clash</h1>
            <p>Monte a sua equipa e prepare-se para a vitória!</p>
          </div>
          <div className="clash-timer">
            <h3>Clash do Mundial começa em:</h3>
            <div className="timer-display">
              <span>{timeLeft.dias || '0'}d</span>
              <span>{timeLeft.horas || '0'}h</span>
              <span>{timeLeft.minutos || '0'}m</span>
            </div>
          </div>
        </div>
        <div className="clash-actions">
          <button className="action-button create-team" onClick={() => setCreateModalOpen(true)}><FaPlus /> Criar a Minha Equipa</button>
          <button className="action-button list-player" onClick={handleListPlayer}><FaUser /> Listar-me como Jogador</button>
        </div>
        <div className="view-toggle">
          <button className={viewMode === 'teams' ? 'active' : ''} onClick={() => setViewMode('teams')}>Equipas a Recrutar</button>
          <button className={viewMode === 'players' ? 'active' : ''} onClick={() => setViewMode('players')}>Jogadores Disponíveis</button>
        </div>
        {viewMode === 'teams' && (
          <div className="teams-list-container">
            <h2>Equipas a Recrutar</h2>
            {loading ? <p className="loading-text">A carregar...</p> : teams.length === 0 ? <p className="loading-text">Nenhuma equipa a recrutar.</p> : (
              <div className="teams-compact-grid">
                {teams.map(team => (
                  <motion.div 
                    className="team-compact-card" 
                    key={team.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={{ y: -5, boxShadow: "0px 10px 20px rgba(0, 0, 0, 0.4)" }}
                    onClick={() => openViewModal(team)}
                  >
                    <div className="compact-card-header">
                      <div className="compact-card-team-info">
                        <h4>{team.name}</h4>
                        <span>Tier {team.tier}</span>
                      </div>
                    </div>
                    <div className="compact-card-roster">
                      {rolesOrder.map(role => {
                        const slotData = team.vagas[role];
                        const isFilled = slotData !== null;
                        return (
                          <div key={role} className="roster-slot" title={role}>
                            {isFilled ? (
                              <img src={slotData.avatarImageUrl || 'https://i.imgur.com/8c7eFp3.png'} alt={slotData.nickname} className="roster-avatar" />
                            ) : (
                              <div className="roster-empty-slot">
                                {roleIcons[role]}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                    <button className="compact-card-join-button">
                      Ver Detalhes
                    </button>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        )}
        {viewMode === 'players' && (
          <div className="players-list-container">
             <h2>Jogadores Disponíveis</h2>
             {loading ? <p className="loading-text">A carregar...</p> : players.length === 0 ? <p className="loading-text">Nenhum jogador disponível.</p> : (
              <div className="players-grid">
                {players.map(player => (
                  <motion.div className="player-card" key={player.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
                    <div className="player-card-avatar-hex"><img src={player.avatarImageUrl || 'https://i.imgur.com/8c7eFp3.png'} alt={player.nickname} /></div>
                    <h3>{player.nickname}</h3>
                    <span className="player-elo">{player.eloSoloQ || 'Unranked'}</span>
                    <div className="player-roles">
                      {player.roles?.primary && <div className="role-display-item small primary">{player.roles.primary}</div>}
                      {player.roles?.secondary && <div className="role-display-item small secondary">{player.roles.secondary}</div>}
                    </div>
                    <button className="view-team-button">Convidar</button>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
export default ClashPage;