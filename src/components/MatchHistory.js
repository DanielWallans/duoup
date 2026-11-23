import React from 'react';
import { motion } from 'framer-motion';
import { timeAgo } from '../api';
import '../styles/MatchHistory.css';

const EASE = [0.7, 0, 0.2, 1];
const ROLE = { TOP: 'Topo', JUNGLE: 'Selva', MIDDLE: 'Meio', BOTTOM: 'Atirador', UTILITY: 'Suporte' };
const RESULT = { W: 'Vitória', L: 'Derrota', R: 'Remake' };

// ids de fila da Riot (queueId). 'solo'/'flex' vêm de históricos antigos
const QUEUES = {
  solo: 'Solo/Duo', flex: 'Flex',
  420: 'Solo/Duo', 440: 'Flex', 400: 'Normal', 430: 'Normal', 490: 'Normal', 480: 'Swiftplay',
  450: 'ARAM', 700: 'Clash', 720: 'Clash ARAM', 1700: 'Arena', 1710: 'Arena',
  900: 'URF', 1010: 'URF', 1900: 'URF', 0: 'Personalizada',
};
const queueName = (q) => QUEUES[q] || 'Evento';
const CLASH = new Set([700, 720]);

const duration = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const kda = (m) => (m.deaths ? ((m.kills + m.assists) / m.deaths).toFixed(1) : 'Perfeito');

// Últimas partidas (todas as filas), vindas da Riot no "Atualizar dados"
const MatchHistory = ({ matches, isOwner }) => {
  if (!matches) {
    return (
      <div className="pf-empty">
        {isOwner ? 'Clique em "Atualizar dados" no painel da Riot para puxar suas últimas partidas.' : 'O histórico aparece na próxima atualização de dados deste invocador.'}
      </div>
    );
  }
  if (!matches.length) return <div className="pf-empty">Nenhuma partida recente.</div>;

  const played = matches.filter((m) => m.result !== 'R');
  const wins = played.filter((m) => m.result === 'W').length;
  const avg = (k) => (played.length ? (played.reduce((a, m) => a + m[k], 0) / played.length).toFixed(1) : '0');

  return (
    <>
      <div className="mh-summary">
        <span><strong>{wins}V {played.length - wins}D</strong><small>{played.length ? Math.round((wins / played.length) * 100) : 0}% de vitórias</small></span>
        <span><strong>{avg('kills')} / {avg('deaths')} / {avg('assists')}</strong><small>KDA médio</small></span>
      </div>
      <ol className="mh-list">
        {matches.map((m, i) => (
          <motion.li
            key={m.id || i}
            className={`mh-row r-${m.result}`}
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.45, ease: EASE, delay: 0.2 + i * 0.05 }}
          >
            <img className="mh-champ" src={m.championIcon} alt="" loading="lazy" />
            <div className="mh-main">
              <span className="mh-result">{RESULT[m.result]}</span>
              <span className="mh-sub">{m.champion}{m.role && ROLE[m.role] ? ` · ${ROLE[m.role]}` : ''} · <span className={CLASH.has(m.queue) ? 'mh-clash' : undefined}>{queueName(m.queue)}</span></span>
            </div>
            <div className="mh-kda">
              <span>{m.kills} / <em>{m.deaths}</em> / {m.assists}</span>
              <small>{kda(m)} KDA · {m.killParticipation}% abates</small>
            </div>
            <div className="mh-meta">
              <span>{m.cs} CS</span>
              <small>{duration(m.duration)} · {timeAgo(new Date(m.endedAt).toISOString())}</small>
            </div>
          </motion.li>
        ))}
      </ol>
    </>
  );
};

export default MatchHistory;
