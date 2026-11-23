import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaEyeSlash, FaEye, FaCheck, FaBan, FaUndo, FaSyncAlt, FaFlag } from 'react-icons/fa';
import Header from '../components/Header';
import { confirmDialog } from '../components/Dialog';
import { getModReports, getBannedUsers, modSetHidden, modDismissReports, modSetBanned } from '../api';
import '../styles/ModerationPage.css';

const REASONS = { spam: 'Spam', ofensa: 'Ofensa', odio: 'Discurso de ódio', sexual: 'Conteúdo sexual', golpe: 'Golpe', outro: 'Outro' };

const when = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

// Painel só para administradores (tabela "admins" no banco). O banco também confere:
// mesmo que alguém abra esta página, as funções mod_* recusam quem não é admin.
const ModerationPage = ({ user }) => {
  const [tab, setTab] = useState('pending');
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

  const ban = async (author, value) => {
    if (value && !(await confirmDialog({
      title: `Banir ${author.nickname}?`,
      message: 'A conta não poderá postar, comentar, curtir, mandar mensagem nem entrar na fila. Dá para desbanir depois.',
      confirmLabel: 'Banir',
      danger: true,
    }))) return;
    run(`ban-${author.uid}`, () => modSetBanned(author.uid, value), value ? `${author.nickname} foi banido.` : `${author.nickname} foi desbanido.`);
  };

  const pending = (reports || []).filter((r) => !r.hidden);
  const hidden = (reports || []).filter((r) => r.hidden);
  const list = tab === 'pending' ? pending : hidden;

  return (
    <div className="mod-page">
      <Header user={user} />
      <main className="mod">
        <div className="mod-head">
          <div>
            <h1>Moderação</h1>
            <p>Denúncias da Taverna. Com 3 denúncias o conteúdo já some sozinho; aqui você decide o que fica.</p>
          </div>
          <button className="hx-button ghost mod-refresh" onClick={load} disabled={reports === null}>
            <FaSyncAlt /> Atualizar
          </button>
        </div>

        <div className="mod-tabs" role="tablist">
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

        {reports === null && <p className="mod-empty">Carregando denúncias...</p>}

        {reports !== null && tab !== 'banned' && list.length === 0 && (
          <p className="mod-empty">{tab === 'pending' ? 'Nenhuma denúncia pendente. A Taverna está em paz.' : 'Nada escondido no momento.'}</p>
        )}

        {tab !== 'banned' && list.map((r) => {
          const key = `${r.kind}-${r.id}`;
          return (
            <article key={key} className={`mod-card hx-panel ${r.hidden ? 'is-hidden' : ''}`}>
              <header className="mod-card-head">
                <Link to={`/profile/${r.author.uid}`} className="mod-author">
                  <img src={r.author.avatar} alt="" />
                  <span>{r.author.nickname}</span>
                </Link>
                {r.author.banned && <span className="mod-badge ember">Banido</span>}
                <span className="mod-badge">{r.kind === 'post' ? 'Post' : 'Comentário'}</span>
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
                    <button className="hx-button ghost danger" disabled={busy === `ban-${r.author.uid}`} onClick={() => ban(r.author, true)}>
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
                  <time>banido em {when(b.bannedAt)}</time>
                  <button className="hx-button ghost" disabled={busy === `ban-${b.uid}`} onClick={() => ban(b, false)}>
                    <FaUndo /> Desbanir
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
