import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaUserEdit, FaHistory, FaLifeRing, FaBolt, FaCheckCircle } from 'react-icons/fa';
import { getQueueStats, DEFAULT_AVATAR } from '../api';
import { supabase } from '../supabase';

const ROLE_LABEL = { Top: 'Topo', Jungle: 'Selva', Mid: 'Meio', ADC: 'Atirador', Support: 'Suporte', Fill: 'Qualquer' };
const QUEUES = [
  { id: 'solo', label: 'Solo/Duo' },
  { id: 'flex', label: 'Flex' },
  { id: 'normal', label: 'Normal' },
  { id: 'aram', label: 'ARAM' },
];

const fmtWait = (secs) => {
  if (secs == null) return null;
  if (secs < 60) return 'menos de 1 min';
  return `~${Math.round(secs / 60)} min`;
};

// Barra lateral da página inicial: o seu card de jogador em cima e o resumo da fila embaixo.
const HomeSidebar = ({ user }) => {
  const [stats, setStats] = useState(null);

  // a fila muda o tempo todo: recarrega quando alguém entra/sai e, por garantia, a cada 30 s
  useEffect(() => {
    if (!user) return undefined;
    let alive = true;
    const load = () => getQueueStats().then((st) => { if (alive) setStats(st); }).catch(() => {});
    load();
    const timer = setInterval(load, 30000);
    const channel = supabase
      .channel('home-queue-stats')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'duo_queue' }, load)
      .subscribe();
    return () => { alive = false; clearInterval(timer); supabase.removeChannel(channel); };
  }, [user]);

  if (!user) {
    return (
      <aside className="home-sidebar">
        <div className="hs-card hs-guest">
          <strong>Ache o seu duo</strong>
          <span>Entre para ver a fila e montar o seu card de jogador.</span>
          <Link to="/login" className="hs-cta">Entrar</Link>
        </div>
      </aside>
    );
  }

  const roles = [user.roles?.primary, user.roles?.secondary].filter(Boolean);
  const totalInQueue = Object.values(stats?.in_queue || {}).reduce((a, b) => a + b, 0);

  return (
    <aside className="home-sidebar">
      <div className="hs-card hs-player">
        <div className="hs-head">
          <img src={user.avatarImageUrl || DEFAULT_AVATAR} alt="" />
          <div className="hs-id">
            <strong title={user.nickname}>{user.nickname}</strong>
            {user.riot ? (
              <span className="hs-riot"><FaCheckCircle aria-hidden="true" /> {user.riot.gameName}#{user.riot.tagLine}</span>
            ) : (
              <span className="hs-riot off">Conta Riot não vinculada</span>
            )}
          </div>
        </div>
        <dl className="hs-ranks">
          <div><dt>Solo/Duo</dt><dd>{user.eloSoloQ || 'Sem elo'}</dd></div>
          <div><dt>Flex</dt><dd>{user.eloFlex || 'Sem elo'}</dd></div>
        </dl>
        {roles.length > 0 && (
          <div className="hs-roles">
            {roles.map((r) => <span key={r}>{ROLE_LABEL[r] || r}</span>)}
          </div>
        )}
        <nav className="hs-links" aria-label="Atalhos do perfil">
          <Link to={`/profile/${user.uid}`}><FaUserEdit aria-hidden="true" /> Meu perfil</Link>
          <Link to="/fila"><FaHistory aria-hidden="true" /> Minha fila</Link>
          <Link to="/suporte"><FaLifeRing aria-hidden="true" /> Suporte</Link>
        </nav>
      </div>

      <div className="hs-card hs-queue">
        <h2 className="hs-title">
          Fila agora
          <span className="hs-count">{stats ? totalInQueue : '-'}</span>
        </h2>
        <ul className="hs-modes">
          {QUEUES.map((q) => {
            const n = stats?.in_queue?.[q.id] || 0;
            const wait = fmtWait(stats?.wait?.[q.id]);
            return (
              <li key={q.id} className={n > 0 ? 'active' : ''}>
                <span>{q.label}</span>
                <small>{wait ? `espera ${wait}` : ''}</small>
                <b>{n}</b>
              </li>
            );
          })}
        </ul>
        {stats && (
          <p className="hs-note">
            {stats.duos_24h} {stats.duos_24h === 1 ? 'duo formado' : 'duos formados'} nas últimas 24 h
          </p>
        )}
        <Link to="/fila" className="hs-cta"><FaBolt aria-hidden="true" /> Entrar na fila</Link>
      </div>
    </aside>
  );
};

export default HomeSidebar;
