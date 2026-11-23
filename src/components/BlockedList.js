import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaUnlock } from 'react-icons/fa';
import { getBlockedProfiles, setBlocked, unblockAll, DEFAULT_AVATAR } from '../api';
import useBlocked from '../useBlocked';
import { confirmDialog } from './Dialog';
import '../styles/ProfileCards.css';

// Card do próprio perfil: quem você bloqueou, com desbloquear um a um ou todos de uma vez
const BlockedList = ({ myId }) => {
  const blockedIds = useBlocked(myId);
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    try { setList(await getBlockedProfiles(myId)); } catch { setList([]); }
  }, [myId]);

  // recarrega quando alguém é bloqueado ou desbloqueado em outra parte do site
  useEffect(() => { load(); }, [load, blockedIds]);

  const unblock = async (b) => {
    setBusy(b.uid);
    try {
      await setBlocked(myId, b.uid, false);
      toast.success(`${b.profile?.nickname || 'Jogador'} desbloqueado.`);
    } catch (err) {
      toast.error(err.message || 'Não foi possível desbloquear.');
    } finally {
      setBusy(null);
    }
  };

  const unblockEveryone = async () => {
    const ok = await confirmDialog({
      title: 'Desbloquear todos?',
      message: `${list.length} ${list.length === 1 ? 'jogador volta' : 'jogadores voltam'} a aparecer na Taverna e podem cair com você na fila.`,
      confirmLabel: 'Desbloquear todos',
    });
    if (!ok) return;
    setBusy('all');
    try {
      await unblockAll(myId);
      toast.success('Todos foram desbloqueados.');
    } catch (err) {
      toast.error(err.message || 'Não foi possível desbloquear.');
    } finally {
      setBusy(null);
    }
  };

  if (!list || list.length === 0) return null;

  return (
    <section className="pf-card pc-card">
      <div className="pc-head">
        <h2 className="pf-h2">Bloqueados <span className="pc-count">{list.length}</span></h2>
        {list.length > 1 && (
          <button className="pc-link" onClick={unblockEveryone} disabled={busy === 'all'}>Desbloquear todos</button>
        )}
      </div>
      <ul className="pc-list">
        {list.map((b) => (
          <li key={b.uid}>
            <Link to={`/profile/${b.uid}`} className="pc-person">
              <img src={b.profile?.avatarImageUrl || DEFAULT_AVATAR} alt="" />
              <span>
                <strong>{b.profile?.nickname || 'Jogador'}</strong>
                <small>bloqueado em {new Date(b.blockedAt).toLocaleDateString('pt-BR')}</small>
              </span>
            </Link>
            <button className="pc-btn" onClick={() => unblock(b)} disabled={!!busy} aria-label={`Desbloquear ${b.profile?.nickname || 'jogador'}`}>
              <FaUnlock /> Desbloquear
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default BlockedList;
