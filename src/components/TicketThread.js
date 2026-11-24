import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaImage, FaTimes, FaPaperPlane, FaHeadset, FaExternalLinkAlt, FaCheckCircle, FaMagic } from 'react-icons/fa';
import { supabase } from '../supabase';
import {
  getTicket, replyTicket, markTicketRead, uploadTicketImage, setTicketStatus, timeAgo, DEFAULT_AVATAR,
  TICKET_STATUS, ticketCategoryLabel, playerReasonLabel,
} from '../api';
import { templatesFor, fillTemplate } from '../supportTemplates';
import { LogoMark } from './Logo';
import '../styles/Support.css';

export const StatusChip = ({ status }) => <span className={`tk-status s-${status}`}>{TICKET_STATUS[status] || status}</span>;

const fmt = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

// Conversa de um ticket. staff = visão do suporte (respostas saem como "Suporte DuoUp").
// header: conteúdo extra no topo (ações do suporte). onLoaded(ticket): avisa a página do ticket carregado.
// supportName: nome de atendente do admin (respostas prontas usam "Meu nome é {agente}").
const TicketThread = ({ ticketId, user, staff = false, header = null, onLoaded, supportName = null }) => {
  const [ticket, setTicket] = useState(undefined); // undefined = carregando, null = não encontrado
  const [text, setText] = useState('');
  const [image, setImage] = useState(null); // { file, preview }
  const [sending, setSending] = useState(false);
  const [afterStatus, setAfterStatus] = useState(null); // status aplicado depois de enviar (resposta pronta)
  const endRef = useRef(null);
  const textRef = useRef(null);
  const fileRef = useRef(null);
  const onLoadedRef = useRef(onLoaded);
  onLoadedRef.current = onLoaded;

  const load = useCallback(async () => {
    try {
      const t = await getTicket(ticketId);
      setTicket(t);
      onLoadedRef.current?.(t);
      if (t && (staff ? t.unreadByStaff : t.unreadByUser)) markTicketRead(ticketId).catch(() => {});
    } catch {
      setTicket(null);
    }
  }, [ticketId, staff]);

  useEffect(() => {
    setTicket(undefined);
    load();
    const channel = supabase
      .channel(`ticket-${ticketId}-${staff ? 's' : 'u'}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ticket_messages', filter: `ticket_id=eq.${ticketId}` }, load)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tickets', filter: `id=eq.${ticketId}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [ticketId, staff, load]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [ticket?.messages?.length]);
  useEffect(() => () => { if (image?.preview) URL.revokeObjectURL(image.preview); }, [image]);

  const pick = (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast.error('Envie uma imagem.'); return; }
    setImage({ file, preview: URL.createObjectURL(file) });
  };

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    try {
      const path = image ? await uploadTicketImage(user.uid, image.file) : null;
      await replyTicket(ticketId, text, path);
      if (staff && afterStatus && afterStatus !== ticket?.status) {
        await setTicketStatus(ticketId, afterStatus);
        toast.success(`Resposta enviada e ticket marcado como ${TICKET_STATUS[afterStatus]}.`);
      }
      setText('');
      setImage(null);
      setAfterStatus(null);
      await load();
    } catch (err) {
      toast.error(err.message || 'Não foi possível enviar.');
    } finally {
      setSending(false);
    }
  };

  if (ticket === undefined) return <div className="tk-thread tk-loading">Carregando ticket...</div>;
  if (ticket === null) return <div className="tk-thread tk-loading">Ticket não encontrado.</div>;

  const closed = ticket.status === 'fechado';
  const resolved = ticket.status === 'resolvido';
  const templates = staff ? templatesFor(ticket.category) : [];

  const applyTemplate = (tpl) => {
    if (!supportName) {
      toast.info('Defina primeiro o seu nome de atendente, no topo da lista de tickets.');
      return;
    }
    setText(fillTemplate(tpl, {
      jogador: ticket.author?.nickname,
      agente: supportName,
      alvo: ticket.target?.nickname,
      ticket: ticket.id,
    }));
    setAfterStatus(tpl.status);
    setTimeout(() => textRef.current?.focus(), 30);
  };

  return (
    <div className="tk-thread">
      <header className="tk-head">
        <div className="tk-head-top">
          <span className="tk-id">#{ticket.id}</span>
          <StatusChip status={ticket.status} />
          <span className="tk-cat">{ticketCategoryLabel(ticket.category)}</span>
        </div>
        <h2>{ticket.subject}</h2>
        <p className="tk-meta">
          Aberto {staff && ticket.author ? <>por <Link to={`/profile/${ticket.author.uid}`}>{ticket.author.nickname}</Link> </> : null}
          em {fmt(ticket.createdAt)}
        </p>
        {ticket.category === 'jogador' && (
          <div className="tk-target">
            <span className="tk-target-label">Jogador denunciado</span>
            {ticket.target ? (
              <Link to={`/profile/${ticket.target.uid}`} className="tk-person">
                <img src={ticket.target.avatarImageUrl || DEFAULT_AVATAR} alt="" />
                <span>
                  <strong>{ticket.target.nickname}</strong>
                  <small>{ticket.target.riotId || 'Conta Riot não vinculada'}{ticket.target.banned ? ' · banido' : ''}</small>
                </span>
              </Link>
            ) : <em>Conta apagada</em>}
            <span className="tk-reason">{playerReasonLabel(ticket.reason)}</span>
          </div>
        )}
        {staff && ticket.pageUrl && (
          <p className="tk-meta">Página: <a href={ticket.pageUrl} target="_blank" rel="noreferrer">{ticket.pageUrl.replace(/^https?:\/\/[^/]+/, '') || '/'} <FaExternalLinkAlt /></a></p>
        )}
        {header}
      </header>

      <ol className="tk-messages">
        {ticket.messages.map((m) => {
          const mine = staff ? m.isStaff : !m.isStaff;
          return (
            <li key={m.id} className={`tk-msg ${m.isStaff ? 'staff' : 'player'} ${mine ? 'mine' : ''}`}>
              <div className="tk-msg-author">
                {m.isStaff ? (
                  <span className="tk-staff-badge">
                    <LogoMark size={20} /> {m.staffName ? `${m.staffName} · ` : ''}Suporte DuoUp
                    {staff && m.author ? <small className="tk-staff-real"> (conta {m.author.nickname})</small> : null}
                  </span>
                ) : (
                  <span className="tk-player"><img src={m.author?.avatarImageUrl || DEFAULT_AVATAR} alt="" /> {m.author?.nickname || 'Jogador'}</span>
                )}
                <time title={fmt(m.createdAt)}>{timeAgo(m.createdAt)}</time>
              </div>
              <p>{m.body}</p>
              {m.imageUrl && <a href={m.imageUrl} target="_blank" rel="noreferrer" className="tk-msg-img"><img src={m.imageUrl} alt="Print anexado" /></a>}
            </li>
          );
        })}
        <li ref={endRef} aria-hidden="true" />
      </ol>

      {resolved && (
        <div className="tk-resolved" role="status">
          <FaCheckCircle />
          <div>
            <strong>Caso resolvido</strong>
            <p>
              {staff
                ? 'O jogador foi avisado. Se ele responder, o ticket volta para Aberto.'
                : 'O Suporte DuoUp concluiu este atendimento. Se ainda precisar de ajuda, é só responder aqui que o ticket é reaberto.'}
            </p>
          </div>
        </div>
      )}

      {closed ? (
        <p className="tk-closed">Este ticket foi fechado. {staff ? 'Reabra mudando o status.' : 'Se precisar, abra um novo.'}</p>
      ) : (
        <form className="tk-reply" onSubmit={send} onPaste={(e) => {
          const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/'));
          if (f) { e.preventDefault(); pick(f); }
        }}
        >
          {staff && (
            <span className="tk-reply-as">
              <FaHeadset /> Respondendo como {supportName ? <strong>{supportName}</strong> : null} Suporte DuoUp
            </span>
          )}
          {staff && templates.length > 0 && (
            <div className="tk-templates">
              <span className="tk-templates-label"><FaMagic /> Respostas prontas</span>
              {templates.map((tpl) => (
                <button type="button" key={tpl.id} onClick={() => applyTemplate(tpl)} title={tpl.status ? `Depois de enviar: ${TICKET_STATUS[tpl.status]}` : ''}>
                  {tpl.label}
                </button>
              ))}
            </div>
          )}
          <textarea
            ref={textRef}
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 2000))}
            placeholder={staff ? 'Escreva a resposta para o jogador...' : 'Escreva sua mensagem para o suporte...'}
            rows={staff ? 6 : 3}
          />
          {staff && afterStatus && (
            <div className="tk-after">
              Ao enviar, o ticket fica <StatusChip status={afterStatus} />
              <button type="button" onClick={() => setAfterStatus(null)} aria-label="Não mudar o status"><FaTimes /></button>
            </div>
          )}
          {image && (
            <div className="tk-reply-img">
              <img src={image.preview} alt="Print anexado" />
              <button type="button" onClick={() => setImage(null)}><FaTimes /> Remover</button>
            </div>
          )}
          <div className="tk-reply-actions">
            <button type="button" className="tk-attach" onClick={() => fileRef.current?.click()}><FaImage /> Print</button>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
            <button className="hx-button" disabled={sending || !text.trim()}><FaPaperPlane /> {sending ? 'Enviando' : 'Enviar'}</button>
          </div>
        </form>
      )}
    </div>
  );
};

export default TicketThread;
