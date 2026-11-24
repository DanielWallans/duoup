import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FaBan } from 'react-icons/fa';
import '../styles/BanDialog.css';

// Janela de banimento: prazo + motivo. Uso:
//   const r = await banDialog({ nickname, suggestedReason });  // null = cancelou
//   r = { reason, days }  (days null = permanente)
// O <BanDialogHost /> fica montado uma vez no App.

export const BAN_DURATIONS = [
  { days: 1, label: '1 dia' },
  { days: 3, label: '3 dias' },
  { days: 7, label: '7 dias' },
  { days: 14, label: '14 dias' },
  { days: 30, label: '30 dias' },
  { days: null, label: 'Permanente' },
];

const QUICK_REASONS = [
  'Ofensa ou xingamento a outros jogadores.',
  'Racismo, discurso de ódio ou preconceito.',
  'Assédio ou perseguição.',
  'Ameaça a outro jogador.',
  'Publicação de pornografia ou conteúdo sexual.',
  'Spam, golpe ou venda de conta.',
  'Trapaça ou elo falso.',
];

let openFn = null;
export const banDialog = (opts) => new Promise((resolve) => {
  if (!openFn) { resolve(null); return; }
  openFn({ ...opts, resolve });
});

export const BanDialogHost = () => {
  const [dlg, setDlg] = useState(null);
  const [days, setDays] = useState(7);
  const [reason, setReason] = useState('');
  const textRef = useRef(null);

  useEffect(() => {
    openFn = (opts) => {
      setDays(7);
      setReason(opts.suggestedReason || '');
      setDlg(opts);
    };
    return () => { openFn = null; };
  }, []);

  useEffect(() => {
    if (!dlg) return undefined;
    const t = setTimeout(() => textRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, [dlg]);

  const close = (result) => {
    dlg?.resolve(result);
    setDlg(null);
  };

  const valid = reason.trim().length >= 3;

  return (
    <AnimatePresence>
      {dlg && (
        <motion.div
          className="bd-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) close(null); }}
          onKeyDown={(e) => { if (e.key === 'Escape') close(null); }}
        >
          <motion.form
            className="bd hx-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bd-title"
            onSubmit={(e) => { e.preventDefault(); if (valid) close({ reason: reason.trim(), days }); }}
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.7, 0, 0.2, 1] }}
          >
            <div className="bd-icon"><FaBan /></div>
            <h2 id="bd-title">Banir {dlg.nickname}</h2>
            <p className="bd-sub">O jogador recebe um aviso com o motivo e o prazo. Enquanto durar, não posta, não comenta, não manda mensagem e não entra na fila.</p>

            <span className="bd-label">Duração</span>
            <div className="bd-durations" role="radiogroup" aria-label="Duração do banimento">
              {BAN_DURATIONS.map((d) => (
                <button
                  type="button"
                  key={d.label}
                  role="radio"
                  aria-checked={days === d.days}
                  className={`${days === d.days ? 'on' : ''} ${d.days === null ? 'perm' : ''}`}
                  onClick={() => setDays(d.days)}
                >
                  {d.label}
                </button>
              ))}
            </div>

            <label className="bd-label" htmlFor="bd-reason">Motivo (o jogador vai ler)</label>
            <div className="bd-quick">
              {QUICK_REASONS.map((r) => (
                <button type="button" key={r} onClick={() => setReason(r)} className={reason === r ? 'on' : ''}>{r.replace(/\.$/, '')}</button>
              ))}
            </div>
            <textarea
              id="bd-reason"
              ref={textRef}
              value={reason}
              onChange={(e) => setReason(e.target.value.slice(0, 300))}
              rows={3}
              placeholder="Explique em poucas palavras o que a pessoa fez."
            />

            <div className="bd-actions">
              <button type="button" className="hx-button ghost" onClick={() => close(null)}>Cancelar</button>
              <button type="submit" className="hx-button bd-confirm" disabled={!valid}>
                <FaBan /> Banir {days ? `por ${BAN_DURATIONS.find((d) => d.days === days)?.label}` : 'permanentemente'}
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
