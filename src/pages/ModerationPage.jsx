import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaEyeSlash, FaEye, FaCheck, FaBan, FaUndo, FaSyncAlt, FaFlag } from 'react-icons/fa';
import Header from '../components/Header';
import StaffTickets from '../components/StaffTickets';
import { confirmDialog } from '../components/Dialog';
import { banDialog } from '../components/BanDialog';
import { getModReports, getBannedUsers, modSetHidden, modDismissReports, modSetBanned } from '../api';
import '../styles/ModerationPage.css';

const REASONS = { spam: 'Spam', ofensa: 'Ofensa', odio: 'Racismo, ódio ou preconceito', sexual: 'Pornografia ou conteúdo sexual', golpe: 'Golpe', outro: 'Outro' };

// motivo sugerido ao banir o autor de um conteúdo denunciado
const CONTENT_BAN_REASON = {
  sexual: 'Publicação de pornografia ou conteúdo sexual.',
  odio: 'Racismo, discurso de ódio ou preconceito.',
  ofensa: 'Ofensa ou xingamento a outros jogadores.',
  spam: 'Spam, golpe ou venda de conta.',
  golpe: 'Spam, golpe ou venda de conta.',
};

const when = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

// Painel só para administradores (tabela "admins" no banco). O banco também confere:
// mesmo que alguém abra esta página, as funções mod_* recusam quem não é admin.
const ModerationPage = ({ user }) => {
  const [tab, setTab] = useState('tickets');
  const [searchParams] = useSearchParams();
  const openTicket = Number(searchParams.get('ticket')) || null;
  useEffect(() => { if (openTicket) setTab('tickets'); }, [openTicket]);
  const [ticketsUnread, setTicketsUnread] = useState(0);
  const isContent = tab === 'pending' || tab === 'hidden';
  const [reports, setReports] = useState(null);
  const [banned, setBanned] = useState([]);
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    try {
      const [r, b] = await Promise.all([getModReports(), getBannedUsers()]);
      setReports(r);
      setBanned(b);
    } catch (err) {
      toast.error(err.message);
      setReports([]);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const run = async (key, fn, okMsg) => {
    setBusy(key);
    try {
      await fn();
      if (okMsg) toast.success(okMsg);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  // banir abre a janela de prazo e motivo; revogar pede confirmação. O jogador é avisado nos dois casos.
  const ban = async (author, value, suggestedReason = '') => {
    if (value) {
      const r = await banDialog({ nickname: author.nickname, suggestedReason });
      if (!r) return;
      run(`ban-${author.uid}`, () => modSetBanned(author.uid, true, r.reason, r.days),
        `${author.nickname} foi banido ${r.days ? `por ${r.days} ${r.days === 1 ? 'dia' : 'dias'}` : 'permanentemente'}.`);
      return;
    }
    const ok = await confirmDialog({
      title: `Revogar o banimento de ${author.nickname}?`,
      message: 'A conta volta a funcionar na hora e o jogador recebe um aviso.',
      confirmLabel: 'Revogar banimento',
    });
    if (ok) run(`ban-${author.uid}`, () => modSetBanned(author.uid, false), `Banimento de ${author.nickname} revogado.`);
  };

  const pending = (reports || []).filter((r) => !r.hidden);
  const hidden = (reports || []).filter((r) => r.hidden);
  const list = tab === 'pending' ? pending : hidden;

  return (
    <div className="mod-page">
      <Header user={user} />
      <main className={`mod ${tab === 'tickets' ? 'mod-wide' : ''}`}>
        <div className="mod-head">
          <div>
            <h1>Moderação</h1>
            <p>
              {tab === 'tickets'
                ? 'Tickets dos jogadores: denúncias, problemas e pedidos. Responda como Suporte DuoUp e mude o status.'
                : 'Denúncias do Feed. Com 3 denúncias o conteúdo já some sozinho; aqui você decide o que fica.'}
            </p>
          </div>
          <button className="hx-button ghost mod-refresh" onClick={load} disabled={reports === null} hidden={tab === 'tickets'}>
            <FaSyncAlt /> Atualizar
          </button>
        </div>

        <div className="mod-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'tickets'} className={tab === 'tickets' ? 'on' : ''} onClick={() => setTab('tickets')}>
            Tickets {ticketsUnread > 0 && <span className="mod-tab-alert">{ticketsUnread} novos</span>}
          </button>
          <button role="tab" aria-selected={tab === 'pending'} className={tab === 'pending' ? 'on' : ''} onClick={() => setTab('pending')}>
            Visíveis com denúncia <span>{pending.length}</span>
          </button>
          <button role="tab" aria-selected={tab === 'hidden'} className={tab === 'hidden' ? 'on' : ''} onClick={() => setTab('hidden')}>
            Escondidos <span>{hidden.length}</span>
          </button>
          <button role="tab" aria-selected={tab === 'banned'} className={tab === 'banned' ? 'on' : ''} onClick={() => setTab('banned')}>
            Banidos <span>{banned.length}</span>
          </button>
        </div>

        {tab === 'tickets' && <StaffTickets user={user} onUnreadChange={setTicketsUnread} openTicket={openTicket} />}

        {reports === null && isContent && <p className="mod-empty">Carregando denúncias...</p>}

        {reports !== null && isContent && list.length === 0 && (
          <p className="mod-empty">{tab === 'pending' ? 'Nenhuma denúncia pendente. O Feed está em paz.' : 'Nada escondido no momento.'}</p>
        )}

        {isContent && list.map((r) => {
          const key = `${r.kind}-${r.id}`;
          return (
            <article key={key} className={`mod-card hx-panel ${r.hidden ? 'is-hidden' : ''}`}>
              <header className="mod-card-head">
                <Link to={`/profile/${r.author.uid}`} className="mod-author">
                  <img src={r.author.avatar} alt="" />
                  <span>{r.author.nickname}</span>
                </Link>
                {r.author.banned && <span className="mod-badge ember">Banido</span>}
                <span className="mod-badge">{{ post: 'Post', comment: 'Comentário', message: 'Chat geral' }[r.kind] || r.kind}</span>
                {r.hidden && <span className="mod-badge dim">Escondido</span>}
                <time>{when(r.createdAt)}</time>
              </header>

              {r.body && <p className="mod-body">{r.body}</p>}
              {r.images.length > 0 && (
                <div className="mod-images">
                  {r.images.map((src) => (
                    <a key={src} href={src} target="_blank" rel="noreferrer"><img src={src} alt="Print do post" /></a>
                  ))}
                </div>
              )}

              <div className="mod-reports">
                <span className="mod-count"><FaFlag /> {r.count} {r.count === 1 ? 'denúncia' : 'denúncias'}</span>
                {r.reasons.map((reason) => <span key={reason} className="mod-reason">{REASONS[reason] || reason}</span>)}
                <span className="mod-last">última em {when(r.lastAt)}</span>
              </div>
              {r.details.length > 0 && (
                <ul className="mod-details">
                  {r.details.map((d, i) => <li key={i}>“{d}”</li>)}
                </ul>
              )}

              <div className="mod-actions">
                {r.hidden ? (
                  <button className="hx-button ghost" disabled={busy === key} onClick={() => run(key, () => modSetHidden(r.kind, r.id, false), 'Conteúdo restaurado.')}>
                    <FaEye /> Restaurar
                  </button>
                ) : (
                  <button className="hx-button" disabled={busy === key} onClick={() => run(key, () => modSetHidden(r.kind, r.id, true), 'Conteúdo escondido.')}>
                    <FaEyeSlash /> Esconder
                  </button>
                )}
                <button className="hx-button ghost" disabled={busy === key} onClick={() => run(key, () => modDismissReports(r.kind, r.id), 'Denúncias descartadas.')}>
                  <FaCheck /> Descartar denúncias
                </button>
                {r.author.uid !== user.uid && (
                  r.author.banned ? (
                    <button className="hx-button ghost" disabled={busy === `ban-${r.author.uid}`} onClick={() => ban(r.author, false)}>
                      <FaUndo /> Desbanir autor
                    </button>
                  ) : (
                    <button className="hx-button ghost danger" disabled={busy === `ban-${r.author.uid}`} onClick={() => ban(r.author, true, CONTENT_BAN_REASON[r.reasons[0]] || '')}>
                      <FaBan /> Banir autor
                    </button>
                  )
                )}
              </div>
            </article>
          );
        })}

        {tab === 'banned' && (
          banned.length === 0 ? (
            <p className="mod-empty">Ninguém banido.</p>
          ) : (
            <ul className="mod-banned">
              {banned.map((b) => (
                <li key={b.uid} className="hx-panel">
                  <Link to={`/profile/${b.uid}`} className="mod-author">
                    <img src={b.avatar} alt="" />
                    <span>{b.nickname}</span>
                  </Link>
                  <span className="mod-ban-info">
                    <time>banido em {when(b.bannedAt)}</time>
                    <span className={`mod-ban-until ${b.banUntil ? '' : 'perm'}`}>{b.banUntil ? `até ${when(b.banUntil)}` : 'permanente'}</span>
                    {b.banReason && <span className="mod-ban-reason">{b.banReason}</span>}
                  </span>
                  <button className="hx-button ghost" disabled={busy === `ban-${b.uid}`} onClick={() => ban(b, false)}>
                    <FaUndo /> Revogar banimento
                  </button>
                </li>
              ))}
            </ul>
          )
        )}
      </main>
    </div>
  );
};

export default ModerationPage;
