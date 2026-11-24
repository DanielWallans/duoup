import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaCopy, FaHeart, FaBrain, FaFistRaised, FaExclamationTriangle, FaRunning, FaMinusCircle, FaHourglassHalf } from 'react-icons/fa';
import { getDuoHistory, DEFAULT_AVATAR } from '../api';
import '../styles/ProfileCards.css';

const QUEUE_LABEL = { solo: 'Solo/Duo', flex: 'Flex', normal: 'Normal', aram: 'ARAM' };
const REVIEW = {
  bomCompanheiro: { label: 'Bom companheiro', icon: <FaHeart />, good: true },
  estrategico: { label: 'Estratégico', icon: <FaBrain />, good: true },
  jogouMuito: { label: 'Jogou muito', icon: <FaFistRaised />, good: true },
  toxico: { label: 'Tóxico', icon: <FaExclamationTriangle />, good: false },
  afk: { label: 'AFK ou quitou', icon: <FaRunning />, good: false },
};

const fmtDate = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

const reviewTag = (d) => {
  if (d.played === false) return <span className="pc-tag dim"><FaMinusCircle /> Não jogaram</span>;
  const r = REVIEW[d.reviewType];
  if (r) return <span className={`pc-tag ${r.good ? 'good' : 'bad'}`}>{r.icon} {r.label}</span>;
  return <span className="pc-tag dim"><FaHourglassHalf /> Sem avaliação</span>;
};

// Card do próprio perfil: os duos formados pela fila, com a avaliação que você deu
const DuoHistory = () => {
  const [list, setList] = useState(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    getDuoHistory(30).then(setList).catch(() => setList([]));
  }, []);

  const copy = async (riotId) => {
    try { await navigator.clipboard.writeText(riotId); toast.success('Riot ID copiado.'); } catch { toast.error('Não foi possível copiar.'); }
  };

  if (!list) return null;
  const shown = showAll ? list : list.slice(0, 5);

  return (
    <section className="pf-card pc-card">
      <div className="pc-head">
        <h2 className="pf-h2">Seus duos {list.length > 0 && <span className="pc-count">{list.length}</span>}</h2>
      </div>
      {list.length === 0 ? (
        <p className="pf-muted">
          Nenhum duo ainda. <Link to="/fila" className="pc-inline">Entre na fila</Link> e os duos formados aparecem aqui.
        </p>
      ) : (
        <>
          <ul className="pc-list">
            {shown.map((d) => (
              <li key={d.matchId} className="pc-duo">
                <Link to={`/profile/${d.partner?.uid}`} className="pc-person">
                  <img src={d.partner?.avatarImageUrl || DEFAULT_AVATAR} alt="" />
                  <span>
                    <strong>{d.partner?.nickname || 'Jogador'}</strong>
                    <small>{QUEUE_LABEL[d.queueType] || d.queueType} · {fmtDate(d.matchedAt)}</small>
                  </span>
                </Link>
                <div className="pc-duo-side">
                  {reviewTag(d)}
                  {d.riotId && (
                    <button className="pc-icon-btn" onClick={() => copy(d.riotId)} title={`Copiar ${d.riotId}`} aria-label={`Copiar Riot ID ${d.riotId}`}>
                      <FaCopy />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {list.length > 5 && (
            <button className="pc-link pc-more" onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Mostrar menos' : `Ver todos os ${list.length}`}
            </button>
          )}
        </>
      )}
    </section>
  );
};

export default DuoHistory;
