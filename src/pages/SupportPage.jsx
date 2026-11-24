import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaPlus, FaChevronLeft, FaImage, FaTimes, FaSearch, FaShieldAlt, FaBug, FaUserLock, FaQuestionCircle, FaLock } from 'react-icons/fa';
import Header from '../components/Header';
import TicketThread, { StatusChip } from '../components/TicketThread';
import { supabase } from '../supabase';
import {
  getMyTickets, createTicket, closeMyTicket, uploadTicketImage, searchPlayers, getProfile, timeAgo, DEFAULT_AVATAR,
  TICKET_CATEGORIES, PLAYER_REPORT_REASONS, ticketCategoryLabel,
} from '../api';
import { confirmDialog } from '../components/Dialog';
import '../styles/Support.css';

const CATEGORY_ICON = { jogador: <FaShieldAlt />, bug: <FaBug />, conta: <FaUserLock />, outro: <FaQuestionCircle /> };

// ---------------------------------------------------------------- escolher o jogador denunciado
const PlayerPicker = ({ value, onChange, myId }) => {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState([]);

  useEffect(() => {
    const t = term.trim();
    if (t.replace('#', '').length < 2) { setResults([]); return undefined; }
    let alive = true;
    const timer = setTimeout(() => {
      searchPlayers(t).then((r) => { if (alive) setResults(r.filter((p) => p.uid !== myId)); }).catch(() => {});
    }, 250);
    return () => { alive = false; clearTimeout(timer); };
  }, [term, myId]);

  if (value) {
    return (
      <div className="sp-picked">
        <img src={value.avatarImageUrl || DEFAULT_AVATAR} alt="" />
        <span><strong>{value.nickname}</strong>{value.riotId && <small>{value.riotId}</small>}</span>
        <button type="button" onClick={() => onChange(null)}><FaTimes /> Trocar</button>
      </div>
    );
  }
  return (
    <div className="sp-picker">
      <label className="sp-search">
        <FaSearch aria-hidden="true" />
        <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Nickname ou Riot ID (Nome#TAG)" autoComplete="off" aria-label="Buscar jogador" />
      </label>
      {results.length > 0 && (
        <ul className="sp-results">
          {results.map((p) => (
            <li key={p.uid}>
              <button type="button" onClick={() => { onChange(p); setTerm(''); }}>
                <img src={p.avatarImageUrl || DEFAULT_AVATAR} alt="" />
                <span><strong>{p.nickname}</strong><small>{p.riotId || 'Conta Riot não vinculada'}</small></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

// ---------------------------------------------------------------- novo ticket
const NewTicket = ({ user }) => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [category, setCategory] = useState(params.get('tipo') && TICKET_CATEGORIES.some((c) => c.id === params.get('tipo')) ? params.get('tipo') : null);
  const [target, setTarget] = useState(null);
  const [reason, setReason] = useState(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [image, setImage] = useState(null);
  const [sending, setSending] = useState(false);
  const fileRef = useRef(null);

  // /suporte/novo?tipo=jogador&alvo=<id>: vem do botão "Denunciar" do perfil
  useEffect(() => {
    const alvo = params.get('alvo');
    if (!alvo || alvo === user.uid) return;
    getProfile(alvo).then((p) => {
      if (p) setTarget({ ...p, riotId: p.riot ? `${p.riot.gameName}#${p.riot.tagLine}` : null });
    }).catch(() => {});
  }, [params, user.uid]);

  useEffect(() => () => { if (image?.preview) URL.revokeObjectURL(image.preview); }, [image]);

  const pick = (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast.error('Envie uma imagem.'); return; }
    setImage({ file, preview: URL.createObjectURL(file) });
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!category) return toast.info('Escolha o tipo do ticket.');
    if (category === 'jogador' && (!target || !reason)) return toast.info('Escolha o jogador e o motivo.');
    const subj = subject.trim() || (category === 'jogador' && target ? `Denúncia: ${target.nickname}` : '');
    if (subj.length < 3) return toast.info('Dê um título curto para o ticket.');
    if (body.trim().length < 10) return toast.info('Conte um pouco mais (pelo menos 10 caracteres).');
    setSending(true);
    try {
      const path = image ? await uploadTicketImage(user.uid, image.file) : null;
      const id = await createTicket({
        category, subject: subj, body, targetId: target?.uid, reason, imagePath: path, pageUrl: null,
      });
      toast.success(`Ticket #${id} aberto. Você recebe uma notificação quando o suporte responder.`);
      navigate(`/suporte/${id}`, { replace: true });
    } catch (err) {
      toast.error(err.message || 'Não foi possível abrir o ticket.');
      setSending(false);
    }
    return undefined;
  };

  return (
    <form className="sp-new hx-panel" onSubmit={submit} onPaste={(e) => {
      const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/'));
      if (f) { e.preventDefault(); pick(f); }
    }}
    >
      <Link to="/suporte" className="sp-back"><FaChevronLeft /> Meus tickets</Link>
      <h1>Abrir ticket</h1>

      <fieldset className="sp-field">
        <legend>Sobre o que é?</legend>
        <div className="sp-cats">
          {TICKET_CATEGORIES.map((c) => (
            <button type="button" key={c.id} className={category === c.id ? 'on' : ''} onClick={() => setCategory(c.id)} aria-pressed={category === c.id}>
              <span className="sp-cat-icon">{CATEGORY_ICON[c.id]}</span>
              <strong>{c.label}</strong>
              <small>{c.hint}</small>
            </button>
          ))}
        </div>
      </fieldset>

      {category === 'jogador' && (
        <>
          <fieldset className="sp-field">
            <legend>Quem você quer denunciar?</legend>
            <PlayerPicker value={target} onChange={setTarget} myId={user.uid} />
          </fieldset>
          <fieldset className="sp-field">
            <legend>O que aconteceu?</legend>
            <div className="sp-reasons" role="radiogroup">
              {PLAYER_REPORT_REASONS.map((r) => (
                <button type="button" key={r.id} role="radio" aria-checked={reason === r.id} className={reason === r.id ? 'on' : ''} onClick={() => setReason(r.id)}>
                  {r.label}
                </button>
              ))}
            </div>
          </fieldset>
        </>
      )}

      {category && (
        <>
          <label className="sp-field">
            <span className="sp-label">Título {category === 'jogador' && <small>(opcional)</small>}</span>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value.slice(0, 120))}
              placeholder={category === 'jogador' ? `Denúncia: ${target?.nickname || 'jogador'}` : 'Resuma em uma frase'}
            />
          </label>
          <label className="sp-field">
            <span className="sp-label">Descrição</span>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value.slice(0, 2000))}
              rows={6}
              placeholder={category === 'jogador'
                ? 'Conte o que a pessoa fez, onde (chat geral, chat privado, partida) e quando. Prints ajudam muito.'
                : 'Conte o que aconteceu e o que você estava fazendo.'}
            />
            <small className="sp-count">{body.length}/2000</small>
          </label>

          <div className="sp-field">
            {image ? (
              <div className="sp-image">
                <img src={image.preview} alt="Print anexado" />
                <button type="button" onClick={() => setImage(null)}><FaTimes /> Remover print</button>
              </div>
            ) : (
              <button type="button" className="sp-attach" onClick={() => fileRef.current?.click()}>
                <FaImage /> Anexar print <small>ou cole com Ctrl+V</small>
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
            <p className="sp-private"><FaLock /> O ticket e os prints são vistos só por você e pela equipe do DuoUp. A pessoa denunciada não sabe quem denunciou.</p>
          </div>

          <div className="sp-actions">
            <Link to="/suporte" className="hx-button ghost">Cancelar</Link>
            <button className="hx-button" disabled={sending}>{sending ? 'Enviando...' : 'Abrir ticket'}</button>
          </div>
        </>
      )}
    </form>
  );
};

// ---------------------------------------------------------------- lista
const MyTickets = ({ user }) => {
  const [list, setList] = useState(null);

  const load = useCallback(() => {
    getMyTickets(user.uid).then(setList).catch(() => setList([]));
  }, [user.uid]);

  useEffect(() => {
    load();
    const channel = supabase
      .channel(`my-tickets-${user.uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets', filter: `user_id=eq.${user.uid}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user.uid, load]);

  return (
    <section className="sp-list-wrap">
      <div className="sp-list-head">
        <div>
          <h1>Suporte</h1>
          <p>Denuncie jogadores, avise de problemas e acompanhe as respostas da equipe do DuoUp.</p>
        </div>
        <Link to="/suporte/novo" className="hx-button"><FaPlus /> Abrir ticket</Link>
      </div>

      {list === null && <p className="sp-empty">Carregando...</p>}
      {list?.length === 0 && (
        <div className="sp-empty hx-panel">
          <p>Você ainda não abriu nenhum ticket.</p>
          <p className="sp-muted">Se alguém te ofendeu, foi racista ou agiu de má-fé, ou se algo não funcionou, abra um ticket que a equipe responde por aqui.</p>
        </div>
      )}
      {list?.length > 0 && (
        <ul className="sp-list">
          {list.map((t) => (
            <li key={t.id}>
              <Link to={`/suporte/${t.id}`} className={`sp-item hx-panel ${t.unreadByUser ? 'unread' : ''}`}>
                <span className="sp-item-icon">{CATEGORY_ICON[t.category]}</span>
                <span className="sp-item-text">
                  <strong>{t.subject}</strong>
                  <small>#{t.id} · {ticketCategoryLabel(t.category)} · atualizado {timeAgo(t.updatedAt) === 'agora' ? 'agora' : `há ${timeAgo(t.updatedAt)}`}</small>
                </span>
                {t.unreadByUser && <span className="sp-new-dot">Nova resposta</span>}
                <StatusChip status={t.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

// ---------------------------------------------------------------- página
const SupportPage = ({ user }) => {
  const { ticketId } = useParams();
  const navigate = useNavigate();
  const [current, setCurrent] = useState(null);
  const isNew = ticketId === 'novo';
  const id = !isNew && ticketId ? Number(ticketId) : null;

  const close = async () => {
    const ok = await confirmDialog({
      title: 'Fechar este ticket?',
      message: 'Use quando o seu problema já foi resolvido. Depois de fechado, não dá para responder nele.',
      confirmLabel: 'Fechar ticket',
    });
    if (!ok) return;
    try { await closeMyTicket(id); toast.success('Ticket fechado.'); navigate('/suporte'); } catch (err) { toast.error(err.message); }
  };

  return (
    <div className="sp-page">
      <Header user={user} />
      <main className="sp">
        {isNew && <NewTicket user={user} />}
        {!isNew && !id && <MyTickets user={user} />}
        {id && (
          <>
            <Link to="/suporte" className="sp-back"><FaChevronLeft /> Meus tickets</Link>
            <TicketThread
              ticketId={id}
              user={user}
              onLoaded={setCurrent}
              header={current && !['fechado'].includes(current.status) ? (
                <button className="tk-close-btn" onClick={close}>Meu problema foi resolvido, fechar ticket</button>
              ) : null}
            />
          </>
        )}
      </main>
    </div>
  );
};

export default SupportPage;
