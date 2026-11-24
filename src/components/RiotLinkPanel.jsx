import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'react-toastify';
import { FaSyncAlt, FaCheck, FaUnlink } from 'react-icons/fa';
import { riotAction, getRiotLinkRequest, profileIconUrl } from '../api';
import { confirmDialog } from './Dialog';
import '../styles/RiotLinkPanel.css';

const EASE = [0.7, 0, 0.2, 1];
const SYNC_COOLDOWN_S = 120; // mesmo intervalo da edge function riot

// segundos que faltam para poder atualizar de novo (0 = liberado)
const useCooldown = (syncedAt) => {
  const left = () => (syncedAt ? Math.max(0, Math.ceil(SYNC_COOLDOWN_S - (Date.now() - new Date(syncedAt).getTime()) / 1000)) : 0);
  const [secs, setSecs] = useState(left);
  useEffect(() => {
    setSecs(left());
    const t = setInterval(() => {
      const s = left();
      setSecs(s);
      if (s <= 0) clearInterval(t);
    }, 1000);
    return () => clearInterval(t);
  }, [syncedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  return secs;
};
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

const timeAgo = (iso) => {
  if (!iso) return 'nunca';
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'agora mesmo';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `há ${h} h` : `há ${Math.round(h / 24)} dias`;
};

// Painel do dono do perfil para vincular a conta Riot (prova pelo ícone de invocador) e sincronizar os dados.
const RiotLinkPanel = ({ user, riot, onChanged }) => {
  const [riotId, setRiotId] = useState('');
  const [pending, setPending] = useState(null); // { gameName, tagLine, expectedIcon }
  const [busy, setBusy] = useState(null);
  const cooldown = useCooldown(riot?.syncedAt);

  useEffect(() => {
    if (riot) return;
    getRiotLinkRequest(user.uid)
      .then((r) => r && setPending({ gameName: r.game_name, tagLine: r.tag_line, expectedIcon: r.expected_icon }))
      .catch(() => {});
  }, [user.uid, riot]);

  const run = async (name, fn) => {
    setBusy(name);
    try {
      await fn();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  const start = (e) => {
    e.preventDefault();
    // remove caracteres invisíveis que o cliente do LoL coloca ao copiar o Riot ID
    const cleaned = riotId.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '').replace(/\u00A0/g, ' ');
    const hash = cleaned.lastIndexOf('#');
    const gameName = hash > 0 ? cleaned.slice(0, hash).trim() : '';
    const tagLine = hash > 0 ? cleaned.slice(hash + 1).trim() : '';
    if (!gameName || !tagLine) {
      toast.error('Use o formato Nome#TAG, como aparece no cliente do LoL.');
      return;
    }
    run('start', async () => {
      const r = await riotAction('start', { gameName, tagLine });
      setPending(r);
    });
  };

  const [seenIcon, setSeenIcon] = useState(null); // ícone que a Riot vê agora

  const verify = () =>
    run('verify', async () => {
      try {
        await riotAction('verify');
      } catch (err) {
        if (err.details?.currentIcon != null) setSeenIcon(err.details.currentIcon);
        throw err;
      }
      toast.success('Conta Riot vinculada. Seus dados foram importados.');
      setPending(null);
      setSeenIcon(null);
      await onChanged();
    });

  const sync = () =>
    run('sync', async () => {
      await riotAction('sync');
      toast.success('Dados da Riot atualizados.');
      await onChanged();
    });

  const unlink = () =>
    run('unlink', async () => {
      if (!(await confirmDialog({
        title: 'Desvincular a conta Riot?',
        message: 'Elo, ícone, campeões e partidas saem do seu perfil. Para voltar, será preciso verificar a conta de novo.',
        confirmLabel: 'Desvincular',
        danger: true,
      }))) return;
      await riotAction('unlink');
      toast.info('Conta Riot desvinculada.');
      await onChanged();
    });

  // ---------- vinculada ----------
  if (riot) {
    return (
      <section className="pf-card riot-panel">
        <h2 className="pf-h2">Conta Riot</h2>
        <p className="riot-id">
          <FaCheck className="riot-ok" /> {riot.gameName}<span>#{riot.tagLine}</span>
        </p>
        <p className="pf-muted">Nível {riot.level ?? '?'} · atualizado {timeAgo(riot.syncedAt)}</p>
        <div className="riot-actions">
          <button className={`hx-button riot-sync ${cooldown > 0 ? 'cooling' : ''}`} onClick={sync} disabled={!!busy || cooldown > 0} title={cooldown > 0 ? 'A Riot limita as consultas: dá para atualizar a cada 2 minutos.' : undefined}>
            {cooldown > 0 && busy !== 'sync' && <span className="riot-cool-bar" style={{ transform: `scaleX(${cooldown / SYNC_COOLDOWN_S})` }} aria-hidden="true" />}
            <FaSyncAlt className={busy === 'sync' ? 'riot-spin' : ''} />{' '}
            {busy === 'sync' ? 'Atualizando' : cooldown > 0 ? <>Atualizar em <span className="riot-cool-time">{mmss(cooldown)}</span></> : 'Atualizar dados'}
          </button>
          <button className="riot-unlink" onClick={unlink} disabled={!!busy}><FaUnlink /> Desvincular</button>
        </div>
      </section>
    );
  }

  // ---------- não vinculada / verificação em andamento ----------
  return (
    <section className="pf-card riot-panel">
      <h2 className="pf-h2">Vincular conta Riot</h2>
      <AnimatePresence mode="wait" initial={false}>
        {!pending ? (
          <motion.form key="start" onSubmit={start} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }} transition={{ duration: 0.3, ease: EASE }}>
            <p className="pf-muted">Seu elo, campeões e sequência de partidas passam a vir direto do LoL. Ninguém precisa confiar no que foi digitado.</p>
            <label className="riot-field">
              <span>Riot ID</span>
              <input value={riotId} onChange={(e) => setRiotId(e.target.value)} placeholder="Nome#BR1" autoComplete="off" />
            </label>
            <button className="hx-button riot-full" disabled={!!busy}>{busy === 'start' ? 'Procurando conta' : 'Encontrar minha conta'}</button>
          </motion.form>
        ) : (
          <motion.div key="verify" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }} transition={{ duration: 0.3, ease: EASE }}>
            <p className="pf-muted">
              Para provar que <strong>{pending.gameName}#{pending.tagLine}</strong> é sua, troque o ícone de invocador no cliente do LoL para este:
            </p>
            <div className="riot-icon-target">
              <img src={profileIconUrl(pending.expectedIcon)} alt={`Ícone ${pending.expectedIcon}`} />
              <ol>
                <li>Abra o cliente do LoL</li>
                <li>Clique no seu ícone, no canto superior direito</li>
                <li>Escolha este ícone e salve</li>
              </ol>
            </div>
            {seenIcon != null && (
              <div className="riot-compare">
                <figure><img src={profileIconUrl(pending.expectedIcon)} alt="" /><figcaption>Pedido</figcaption></figure>
                <figure><img src={profileIconUrl(seenIcon)} alt="" /><figcaption>A Riot vê agora</figcaption></figure>
                <p className="pf-muted">
                  Se o seu ícone no cliente já é o pedido, espere 2 ou 3 minutos e verifique de novo. Se forem diferentes, troque para o da esquerda.
                </p>
              </div>
            )}
            <button className="hx-button riot-full" onClick={verify} disabled={!!busy}>{busy === 'verify' ? 'Conferindo' : 'Já troquei, verificar'}</button>
            <button className="riot-back" onClick={() => setPending(null)} disabled={!!busy}>Usar outra conta</button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};

export default RiotLinkPanel;
