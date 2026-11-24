import React, { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { motion, AnimatePresence } from 'framer-motion';
import { FaHeart, FaBrain, FaFistRaised, FaExclamationTriangle, FaRunning, FaEdit, FaUserPlus, FaUserCheck, FaHourglassHalf, FaTimes, FaCommentDots, FaBan, FaFlag } from 'react-icons/fa';
import {
  getProfile, updateMyProfile, getFeedbackCounts, sendFeedback, setBlocked as saveBlocked, DEFAULT_AVATAR,
  sendFriendRequest, acceptFriendRequest, removeFriendship, getFriendshipStatus,
  friendlyError,
} from '../api';
import { supabase } from '../supabase';
import useBlocked from '../useBlocked';
import Header from '../components/Header';
import { confirmDialog } from '../components/Dialog';
import EditProfileModal from '../components/EditProfileModal';
import FeedbackModal from '../components/FeedbackModal';
import RiotLinkPanel from '../components/RiotLinkPanel';
import BannerPicker from '../components/BannerPicker';
import MatchHistory from '../components/MatchHistory';
import DuoHistory from '../components/DuoHistory';
import BlockedList from '../components/BlockedList';
import { skinSplashUrl } from '../api';
import { FaImage } from 'react-icons/fa';
import '../styles/ProfilePage.css';

const POSITIVE = ['bomCompanheiro', 'estrategico', 'jogouMuito'];
const EASE = [0.7, 0, 0.2, 1];
const RING = 2 * Math.PI * 52;

const FEEDBACK_ROWS = [
  { id: 'bomCompanheiro', label: 'Bom companheiro', icon: <FaHeart />, good: true },
  { id: 'estrategico', label: 'Estratégico', icon: <FaBrain />, good: true },
  { id: 'jogouMuito', label: 'Jogou muito', icon: <FaFistRaised />, good: true },
  { id: 'toxico', label: 'Tóxico', icon: <FaExclamationTriangle />, good: false },
  { id: 'afk', label: 'AFK ou quitou', icon: <FaRunning />, good: false },
];

// arte vertical (tela de carregamento) a partir da splash salva no perfil
const loadingArt = (c) => (c.splashUrl || '').replace('/splash/', '/loading/');

const ProfilePage = ({ user, onProfileChange }) => {
  const { userId } = useParams();
  const [profileData, setProfileData] = useState(null);
  const [feedback, setFeedback] = useState({});
  const [loading, setLoading] = useState(true);
  const [featuredChampion, setFeaturedChampion] = useState(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [isBannerOpen, setIsBannerOpen] = useState(false);
  const isOwner = user && user.uid === userId;
  const blockedIds = useBlocked(user?.uid);
  const isBlocked = !!userId && blockedIds.has(userId);
  const [blockBusy, setBlockBusy] = useState(false);
  const [friendStatus, setFriendStatus] = useState(null); // none | sent | received | friends
  const [friendBusy, setFriendBusy] = useState(false);

  // situação da amizade, atualizada em tempo real quando o outro aceita, recusa ou pede
  useEffect(() => {
    if (!user?.uid || !userId || user.uid === userId) { setFriendStatus(null); return undefined; }
    let alive = true;
    const load = () => getFriendshipStatus(user.uid, userId).then((s) => { if (alive) setFriendStatus(s); }).catch(() => {});
    load();
    const channel = supabase
      .channel(`friend-status-${user.uid}-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, load)
      .subscribe();
    return () => { alive = false; supabase.removeChannel(channel); };
  }, [user?.uid, userId]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const fetchProfile = async () => {
      setLoading(true);
      try {
        const [profile, counts] = await Promise.all([getProfile(userId), getFeedbackCounts(userId)]);
        if (cancelled) return;
        setProfileData(profile);
        setFeedback(counts);
      } catch (error) {
        console.error('Erro ao buscar perfil:', error);
        if (!cancelled) {
          setProfileData(null);
          toast.error('Não foi possível carregar o perfil.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchProfile();
    return () => { cancelled = true; };
  }, [userId]);

  useEffect(() => {
    setFeaturedChampion(profileData?.topChampions?.[0] || null);
  }, [profileData]);

  // depois de vincular/sincronizar com a Riot: recarrega o perfil e avisa o app (header usa o ícone)
  const reloadProfile = async () => {
    setProfileData(await getProfile(userId));
    onProfileChange?.();
  };

  const handleProfileUpdate = async (updatedData) => {
    if (!isOwner) return;
    try {
      await updateMyProfile(userId, updatedData);
      setProfileData(prev => ({ ...prev, ...updatedData }));
      setIsEditModalOpen(false);
      onProfileChange?.();
      toast.success('Perfil salvo.');
    } catch (err) {
      console.error('Erro ao atualizar o perfil:', err);
      toast.error(friendlyError(err, 'Não foi possível salvar o perfil. Tente de novo.'));
    }
  };

  const handleBannerSave = async (bannerSkin) => {
    try {
      await updateMyProfile(userId, { bannerSkin });
      setProfileData(prev => ({ ...prev, bannerSkin }));
      toast.success(bannerSkin ? 'Fundo do perfil atualizado.' : 'Fundo removido.');
    } catch (err) {
      console.error('Erro ao salvar fundo:', err);
      toast.error(friendlyError(err, 'Não foi possível salvar o fundo.'));
      throw err;
    }
  };

  const handleFeedbackSubmit = async (feedbackType) => {
    if (isOwner || !user) return;
    try {
      await sendFeedback(user.uid, userId, feedbackType);
      setFeedback(await getFeedbackCounts(userId));
      toast.success('Avaliação enviada.');
    } catch (error) {
      console.error('Erro ao enviar feedback:', error);
      toast.error(friendlyError(error, 'Não foi possível enviar a avaliação.'));
    }
  };

  const toggleBlock = async () => {
    if (!user || isOwner) return;
    const name = profileData?.nickname || 'este jogador';
    if (!isBlocked && !(await confirmDialog({
      title: `Bloquear ${name}?`,
      message: 'Você não verá mais posts, comentários e mensagens dessa pessoa, e vocês não cairão juntos na fila.',
      confirmLabel: 'Bloquear',
      danger: true,
    }))) return;
    setBlockBusy(true);
    try {
      await saveBlocked(user.uid, userId, !isBlocked);
      toast.success(isBlocked ? `${name} desbloqueado.` : `${name} bloqueado.`);
    } catch (error) {
      toast.error(error.message || 'Não foi possível atualizar o bloqueio.');
    } finally {
      setBlockBusy(false);
    }
  };

  // muda o botão na hora e desfaz se o servidor recusar
  const friendAction = async (next, fn, okMsg) => {
    const prev = friendStatus;
    setFriendBusy(true);
    setFriendStatus(next);
    try {
      await fn();
      if (okMsg) toast.success(okMsg);
    } catch (error) {
      setFriendStatus(prev);
      toast.error(error.message || 'Não foi possível atualizar a amizade.');
    } finally {
      setFriendBusy(false);
    }
  };

  const name = profileData?.nickname || 'este jogador';
  const handleAddFriend = () => {
    if (!user) return toast.error('Entre na sua conta para adicionar amigos.');
    if (!userId || user.uid === userId) return undefined;
    return friendAction('sent', () => sendFriendRequest(user.uid, userId), 'Pedido de amizade enviado.');
  };
  const handleCancelRequest = () => friendAction('none', () => removeFriendship(user.uid, userId), 'Pedido cancelado.');
  const handleAcceptRequest = () => friendAction('friends', () => acceptFriendRequest(user.uid, userId), `Agora você e ${name} são amigos.`);
  const handleDeclineRequest = () => friendAction('none', () => removeFriendship(user.uid, userId), 'Pedido recusado.');
  const handleUnfriend = async () => {
    const ok = await confirmDialog({
      title: `Desfazer amizade com ${name}?`,
      message: 'Vocês saem da lista de amigos um do outro e o chat privado fica fechado.',
      confirmLabel: 'Desfazer amizade',
      danger: true,
    });
    if (ok) friendAction('none', () => removeFriendship(user.uid, userId), 'Amizade desfeita.');
  };

  const friendButtons = () => {
    if (isBlocked || !friendStatus) return null;
    if (friendStatus === 'friends') {
      return (
        <button onClick={handleUnfriend} disabled={friendBusy} className="hx-button ghost pf-friend is-friend" title="Clique para desfazer a amizade">
          <FaUserCheck /> <span className="pf-friend-label">Amigos</span><span className="pf-friend-hover">Desfazer amizade</span>
        </button>
      );
    }
    if (friendStatus === 'sent') {
      return (
        <button onClick={handleCancelRequest} disabled={friendBusy} className="hx-button ghost pf-friend is-sent" title="Clique para cancelar o pedido">
          <FaHourglassHalf /> <span className="pf-friend-label">Pedido enviado</span><span className="pf-friend-hover">Cancelar pedido</span>
        </button>
      );
    }
    if (friendStatus === 'received') {
      return (
        <>
          <button onClick={handleAcceptRequest} disabled={friendBusy} className="hx-button"><FaUserCheck /> Aceitar pedido</button>
          <button onClick={handleDeclineRequest} disabled={friendBusy} className="hx-button ghost"><FaTimes /> Recusar</button>
        </>
      );
    }
    return <button onClick={handleAddFriend} disabled={friendBusy} className="hx-button"><FaUserPlus /> Adicionar amigo</button>;
  };

  if (loading || !profileData) {
    return (
      <div className="profile-page">
        <Header user={user} />
        <div className="pf-loading">
          {loading ? (<><span className="pf-loading-hex" />Carregando perfil</>) : 'Este invocador não existe ou saiu do Rift.'}
        </div>
      </div>
    );
  }

  const champions = profileData.topChampions || [];
  // fundo escolhido pelo jogador tem prioridade; senão, a splash do campeão em destaque
  const bannerSplash = profileData.bannerSkin
    ? skinSplashUrl(profileData.bannerSkin.championId, profileData.bannerSkin.num)
    : featuredChampion?.splashUrl || '';
  const CLASH_TIERS = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' };
  const totalFeedback = Object.values(feedback).reduce((a, b) => a + b, 0);
  const positiveFeedback = POSITIVE.reduce((a, k) => a + (feedback[k] || 0), 0);
  const reputation = totalFeedback ? Math.round((positiveFeedback / totalFeedback) * 100) : 0;
  const maxFeedback = Math.max(1, ...FEEDBACK_ROWS.map((r) => feedback[r.id] || 0));
  const roles = [profileData.roles?.primary, profileData.roles?.secondary].filter(Boolean);
  const riot = profileData.riot;
  const form = riot?.recentForm;

  return (
    <div className="profile-page">
      <Header user={user} />
      {isOwner && (<EditProfileModal isOpen={isEditModalOpen} onRequestClose={() => setIsEditModalOpen(false)} userData={profileData} onSave={handleProfileUpdate} user={user} riotLinked={!!profileData.riot} />)}
      {isOwner && (<BannerPicker isOpen={isBannerOpen} onClose={() => setIsBannerOpen(false)} current={profileData.bannerSkin} onSave={handleBannerSave} />)}
      {!isOwner && (<FeedbackModal isOpen={isFeedbackModalOpen} onRequestClose={() => setIsFeedbackModalOpen(false)} onFeedbackSubmit={handleFeedbackSubmit} targetUserName={profileData.nickname} />)}

      {/* banner: a splash troca conforme o campeão em destaque */}
      <section className="pf-banner">
        <AnimatePresence>
          <motion.div
            key={bannerSplash || 'vazio'}
            className={`pf-banner-art ${bannerSplash ? '' : 'pf-banner-empty'}`}
            style={bannerSplash ? { backgroundImage: `url(${bannerSplash})` } : undefined}
            initial={{ opacity: 0, scale: 1.08 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9, ease: EASE }}
          />
        </AnimatePresence>
        <div className="pf-banner-shade" />
        {isOwner && (
          <button className="pf-banner-edit" onClick={() => setIsBannerOpen(true)}>
            <FaImage /> {profileData.bannerSkin ? 'Trocar fundo' : 'Escolher fundo'}
          </button>
        )}

        <div className="pf-identity">
          <motion.div className="pf-avatar" initial={{ scale: 0.6, rotate: -30, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ duration: 0.9, ease: EASE, delay: 0.4 }}>
            <img src={profileData.avatarImageUrl || DEFAULT_AVATAR} alt="" />
          </motion.div>
          <motion.div className="pf-id-text" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.8, ease: EASE, delay: 0.6 }}>
            <h1 className="pf-name">
              {profileData.nickname}
              {riot && <span className="pf-riot-tag">{riot.gameName}#{riot.tagLine}</span>}
            </h1>
            <div className="pf-elos">
              <span className="pf-elo"><small>Solo/Duo</small>{profileData.eloSoloQ || 'Sem elo'}</span>
              <span className="pf-elo"><small>Flex</small>{profileData.eloFlex || 'Sem elo'}</span>
              {roles.length > 0 && <span className="pf-elo pf-elo-role"><small>Rotas</small>{roles.join(' e ')}</span>}
              {profileData.honorLevel != null && (
                <span className="pf-elo pf-elo-declared" title="Informado pelo jogador. A Riot não disponibiliza este dado.">
                  <small>Honra · declarado</small>Nível {profileData.honorLevel}
                </span>
              )}
              {profileData.clashTrophies > 0 && (
                <span className="pf-elo pf-elo-declared" title="Informado pelo jogador. A Riot não disponibiliza este dado.">
                  <small>Clash · declarado</small>
                  {profileData.clashTrophies} {profileData.clashTrophies === 1 ? 'troféu' : 'troféus'}
                  {profileData.clashBestTier ? ` · Tier ${CLASH_TIERS[profileData.clashBestTier]}` : ''}
                </span>
              )}
            </div>
            {form?.results?.length > 0 && (
              <div className="pf-form" aria-label="Últimas partidas ranqueadas">
                <div className="pf-form-pips">
                  {form.results.map((r, i) => (<span key={i} className={r} title={r === 'W' ? 'Vitória' : 'Derrota'}>{r === 'W' ? 'V' : 'D'}</span>))}
                </div>
                {form.streak >= 2 && (
                  <span className={`pf-streak ${form.streakType}`}>
                    {form.streak} {form.streakType === 'W' ? 'vitórias seguidas' : 'derrotas seguidas'}
                  </span>
                )}
              </div>
            )}
          </motion.div>
          <div className="pf-actions">
            {isOwner ? (
              <button onClick={() => setIsEditModalOpen(true)} className="hx-button"><FaEdit /> Editar perfil</button>
            ) : (
              <>
                {friendButtons()}
                {!isBlocked && <button onClick={() => setIsFeedbackModalOpen(true)} className="hx-button ghost"><FaCommentDots /> Avaliar</button>}
                {user && (
                  <button onClick={toggleBlock} disabled={blockBusy} className={`hx-button ghost pf-block ${isBlocked ? 'is-blocked' : ''}`}>
                    <FaBan /> {isBlocked ? 'Desbloquear' : 'Bloquear'}
                  </button>
                )}
                {user && (
                  <Link to={`/suporte/novo?tipo=jogador&alvo=${userId}`} className="hx-button ghost pf-report" title="Denunciar ofensa, racismo, assédio, trapaça...">
                    <FaFlag /> Denunciar
                  </Link>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      <main className="pf-body">
        <section className="pf-champs">
          <h2 className="pf-h2">Campeões principais</h2>
          {champions.length > 0 ? (
            <div className="pf-champ-row">
              {champions.map((c, i) => (
                <motion.button
                  type="button"
                  key={c.name}
                  className={`pf-champ ${featuredChampion?.name === c.name ? 'active' : ''}`}
                  onMouseEnter={() => setFeaturedChampion(c)}
                  onFocus={() => setFeaturedChampion(c)}
                  initial={{ opacity: 0, y: 40, rotateX: -25 }}
                  animate={{ opacity: 1, y: 0, rotateX: 0 }}
                  transition={{ duration: 0.8, ease: EASE, delay: 0.7 + i * 0.12 }}
                >
                  <span className="pf-champ-art" style={{ backgroundImage: `url(${loadingArt(c)})` }} />
                  <span className="pf-champ-info">
                    <span className="pf-champ-name">{c.name}</span>
                    <span className="pf-champ-mastery">
                      {c.masteryLevel ? `Maestria ${c.masteryLevel}` : 'Sem maestria'}
                      {c.masteryPoints > 0 && <em>{c.masteryPoints.toLocaleString('pt-BR')} pts</em>}
                    </span>
                  </span>
                </motion.button>
              ))}
            </div>
          ) : (
            <div className="pf-empty">
              {isOwner ? 'Mostre os campeões que você mais joga. Use "Editar perfil" para adicionar até três.' : 'Este invocador ainda não escolheu seus campeões.'}
            </div>
          )}

          {riot && (
            <section className="pf-history">
              <h2 className="pf-h2">Partidas recentes</h2>
              <MatchHistory matches={form?.matches} isOwner={isOwner} />
            </section>
          )}
        </section>

        <aside className="pf-side">
          {isOwner && <RiotLinkPanel user={user} riot={riot} onChanged={reloadProfile} />}
          <section className="pf-card">
            <h2 className="pf-h2">Sobre</h2>
            <p className={profileData.bio ? 'pf-bio' : 'pf-muted'}>
              {profileData.bio || (isOwner ? 'Conte como você joga: horários, estilo e o que procura num duo.' : 'Sem biografia por enquanto.')}
            </p>
          </section>

          <section className="pf-card">
            <h2 className="pf-h2">Reputação</h2>
            <div className="pf-rep-top">
              <svg viewBox="0 0 120 120" className="pf-rep-ring" role="img" aria-label={totalFeedback ? `${reputation}% de avaliações positivas` : 'Sem avaliações'}>
                <circle cx="60" cy="60" r="52" className="pf-rep-track" />
                <motion.circle
                  cx="60" cy="60" r="52" className="pf-rep-fill"
                  strokeDasharray={RING}
                  initial={{ strokeDashoffset: RING }}
                  animate={{ strokeDashoffset: RING * (1 - reputation / 100) }}
                  transition={{ duration: 1.6, ease: EASE, delay: 0.8 }}
                />
                <text x="60" y="62" className="pf-rep-num">{totalFeedback ? `${reputation}%` : '—'}</text>
                <text x="60" y="80" className="pf-rep-sub">positiva</text>
              </svg>
              <p className="pf-muted">
                {totalFeedback
                  ? `${totalFeedback} ${totalFeedback === 1 ? 'avaliação' : 'avaliações'} de outros jogadores.`
                  : 'Ainda sem avaliações. Elas aparecem depois de jogar com outros invocadores.'}
              </p>
            </div>
            <ul className="pf-bars">
              {FEEDBACK_ROWS.map((r, i) => (
                <li key={r.id} className={r.good ? 'good' : 'bad'}>
                  <span className="pf-bar-label">{r.icon}{r.label}</span>
                  <span className="pf-bar-track">
                    <motion.span className="pf-bar-fill" initial={{ width: 0 }} animate={{ width: `${((feedback[r.id] || 0) / maxFeedback) * 100}%` }} transition={{ duration: 1, ease: EASE, delay: 0.9 + i * 0.08 }} />
                  </span>
                  <span className="pf-bar-n">{feedback[r.id] || 0}</span>
                </li>
              ))}
            </ul>
          </section>

          {isOwner && <DuoHistory />}
          {isOwner && <BlockedList myId={user.uid} />}
        </aside>
      </main>
    </div>
  );
};

export default ProfilePage;
