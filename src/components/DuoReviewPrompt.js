import React, { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'react-toastify';
import { FaHeart, FaBrain, FaFistRaised, FaExclamationTriangle, FaRunning, FaTimes } from 'react-icons/fa';
import { getPendingDuoReviews, reviewDuo, timeAgo, DEFAULT_AVATAR } from '../api';
import '../styles/DuoReviewPrompt.css';

const EASE = [0.7, 0, 0.2, 1];
const CHECK_EVERY = 2 * 60 * 1000;

const OPTIONS = [
  { id: 'bomCompanheiro', label: 'Bom companheiro', icon: <FaHeart />, good: true },
  { id: 'estrategico', label: 'Estratégico', icon: <FaBrain />, good: true },
  { id: 'jogouMuito', label: 'Jogou muito', icon: <FaFistRaised />, good: true },
  { id: 'toxico', label: 'Tóxico', icon: <FaExclamationTriangle />, good: false },
  { id: 'afk', label: 'AFK ou quitou', icon: <FaRunning />, good: false },
];

const QUEUE_LABEL = { solo: 'Solo/Duo', flex: 'Flex', normal: 'Normal', aram: 'ARAM' };

// Card que aparece no canto da tela pedindo a avaliação do último duo formado.
const DuoReviewPrompt = ({ user }) => {
  const [pending, setPending] = useState([]);
  const [snoozed, setSnoozed] = useState(() => new Set());
  const [sending, setSending] = useState(null);
  const [done, setDone] = useState(null); // matchId recém-avaliado (mostra o agradecimento)

  const check = useCallback(async () => {
    try { setPending(await getPendingDuoReviews()); } catch { /* fila não configurada ainda: ignora */ }
  }, []);

  useEffect(() => {
    if (!user?.riot) return undefined;
    check();
    const t = setInterval(check, CHECK_EVERY);
    return () => clearInterval(t);
  }, [user?.riot, check]);

  const current = pending.find((p) => !snoozed.has(p.matchId));

  const answer = async (played, type) => {
    if (!current) return;
    setSending(type || 'skip');
    try {
      await reviewDuo(current.matchId, played, type);
      setDone(played ? current.matchId : null);
      setTimeout(() => {
        setDone(null);
        setPending((list) => list.filter((p) => p.matchId !== current.matchId));
      }, played ? 1400 : 0);
    } catch (err) {
      toast.error(err.message || 'Não foi possível enviar a avaliação.');
    } finally {
      setSending(null);
    }
  };

  const snooze = () => setSnoozed((s) => new Set(s).add(current.matchId));

  return (
    <AnimatePresence>
      {current && (
        <motion.aside
          key={current.matchId}
          className="drp"
          role="dialog"
          aria-label={`Avaliar o duo com ${current.partner.nickname}`}
          initial={{ x: -40, opacity: 0, clipPath: 'inset(0 100% 0 0)' }}
          animate={{ x: 0, opacity: 1, clipPath: 'inset(0 0% 0 0)' }}
          exit={{ x: -40, opacity: 0 }}
          transition={{ duration: 0.6, ease: EASE }}
        >
          <button className="drp-close" onClick={snooze} aria-label="Avaliar depois"><FaTimes /></button>

          <AnimatePresence mode="wait">
            {done === current.matchId ? (
              <motion.div key="thanks" className="drp-thanks" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
                <span className="drp-thanks-hex" />
                Avaliação enviada. Ela ajuda a fila a formar duos melhores.
              </motion.div>
            ) : (
              <motion.div key="ask" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <div className="drp-head">
                  <div className="drp-avatar"><img src={current.partner.avatarImageUrl || DEFAULT_AVATAR} alt="" /></div>
                  <div>
                    <p className="drp-title">Como foi jogar com {current.partner.nickname}?</p>
                    <p className="drp-sub">Duo de {QUEUE_LABEL[current.queueType] || current.queueType} · formado há {timeAgo(current.matchedAt)}</p>
                  </div>
                </div>

                <div className="drp-options">
                  {OPTIONS.map((o) => (
                    <button key={o.id} className={`drp-opt ${o.good ? 'good' : 'bad'}`} onClick={() => answer(true, o.id)} disabled={!!sending}>
                      {o.icon}<span>{o.label}</span>
                    </button>
                  ))}
                </div>

                <div className="drp-foot">
                  <button onClick={() => answer(false)} disabled={!!sending}>Não chegamos a jogar</button>
                  <button onClick={snooze} disabled={!!sending}>Avaliar depois</button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};

export default DuoReviewPrompt;
