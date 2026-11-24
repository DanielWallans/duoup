import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { FaShieldAlt, FaBug, FaUserLock, FaQuestionCircle, FaBan, FaUndo, FaChevronLeft, FaIdBadge } from 'react-icons/fa';
import { supabase } from '../supabase';
import {
  getStaffTickets, setTicketStatus, modSetBanned, getMySupportName, setMySupportName, timeAgo, DEFAULT_AVATAR,
  TICKET_CATEGORIES, TICKET_STATUS, playerReasonLabel,
} from '../api';
import TicketThread, { StatusChip } from './TicketThread';
import { confirmDialog } from './Dialog';
import { banDialog } from './BanDialog';
import '../styles/Support.css';

const CATEGORY_ICON = { jogador: <FaShieldAlt />, bug: <FaBug />, conta: <FaUserLock />, outro: <FaQuestionCircle /> };
const STATUS_FILTERS = [
  { id: 'abertos', label: 'Abertos' },
  { id: 'resolvido', label: 'Resolvidos' },
  { id: 'fechado', label: 'Fechados' },
  { id: 'todos', label: 'Todos' },
];

// motivo sugerido no banimento a partir do motivo da denúncia
const REASON_TO_BAN = {
  ofensa: 'Ofensa ou xingamento a outros jogadores.',
  racismo: 'Racismo, discurso de ódio ou preconceito.',
  assedio: 'Assédio ou perseguição.',
  ameaca: 'Ameaça a outro jogador.',
  trapaca: 'Trapaça ou elo falso.',
  afk: 'AFK ou sabotagem em duos.',
  golpe: 'Spam, golpe ou venda de conta.',
};

// nome de atendente: aparece para o jogador como "Vayne · Suporte DuoUp"
const AgentName = ({ name, onSaved }) => {
  const [editing, setEditing] = useState(!name);
  const [value, setValue] = useState(name || '');
  useEffect(() => { setEditing(!name); setValue(name || ''); }, [name]);

  const save = async (e) => {
    e.preventDefault();
    const v = value.trim();
    if (v.length < 2) return toast.info('Use pelo menos 2 letras.');
    try {
      await setMySupportName(v);
      onSaved(v);
      toast.success(`Pronto! Suas respostas vão sair como "${v} · Suporte DuoUp".`);
    } catch (err) {
      toast.error(err.message);
    }
    return undefined;
  };

  if (!editing) {
    return (
      <div className="st-agent">
        <FaIdBadge /> Você responde como <strong>{name}</strong>
        <button type="button" className="st-agent-edit" onClick={() => setEditing(true)}>trocar</button>
      </div>
    );
  }
  return (
    <form className="st-agent" onSubmit={save}>
      <FaIdBadge /> Seu nome de atendente:
      <input value={value} onChange={(e) => setValue(e.target.value.slice(0, 24))} placeholder="Ex.: Vayne" aria-label="Nome de atendente" />
      <button>Salvar</button>
    </form>
  );
};

// Painel do suporte (aba "Tickets" da Moderação)
const StaffTickets = ({ user, onUnreadChange, openTicket = null }) => {
  const [status, setStatus] = useState('abertos');
  const [category, setCategory] = useState(null);
  const [list, setList] = useState(null);
  const [selected, setSelected] = useState(openTicket);
  const [current, setCurrent] = useState(null);
  const [busy, setBusy] = useState(false);
  const [supportName, setSupportName] = useState(null);

  useEffect(() => { if (openTicket) { setSelected(openTicket); setStatus('todos'); } }, [openTicket]);
  useEffect(() => { getMySupportName().then((n) => setSupportName(n || null)).catch(() => {}); }, []);

  const load = useCallback(async () => {
    try {
      setList(await getStaffTickets(status, category));
    } catch (err) {
      toast.error(err.message);
      setList([]);
    }
  }, [status, category]);

  useEffect(() => {
    load();
    const channel = supabase
      .channel('staff-tickets')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, load)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [load]);

  useEffect(() => {
    if (list) onUnreadChange?.(list.filter((t) => t.unreadByStaff).length);
  }, [list, onUnreadChange]);

  const changeStatus = async (next) => {
    if (!current) return;
    setBusy(true);
    try {
      await setTicketStatus(current.id, next);
      toast.success(`Ticket #${current.id}: ${TICKET_STATUS[next]}. O jogador foi avisado.`);
      load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  // bane (com prazo e motivo) ou revoga o banimento de quem foi denunciado ou de quem abriu o ticket
  const toggleBan = async (who, person) => {
    if (!person) return;
    setBusy(true);
    try {
      if (person.banned) {
        const ok = await confirmDialog({
          title: `Revogar o banimento de ${person.nickname}?`,
          message: 'A conta volta a funcionar na hora e o jogador recebe um aviso.',
          confirmLabel: 'Revogar banimento',
        });
        if (!ok) return;
        await modSetBanned(person.uid, false);
        toast.success(`Banimento de ${person.nickname} revogado.`);
      } else {
        const r = await banDialog({ nickname: person.nickname, suggestedReason: who === 'target' ? REASON_TO_BAN[current.reason] || '' : '' });
        if (!r) return;
        await modSetBanned(person.uid, true, r.reason, r.days);
        toast.success(`${person.nickname} foi banido ${r.days ? `por ${r.days} ${r.days === 1 ? 'dia' : 'dias'}` : 'permanentemente'}. Ele já foi avisado.`);
      }
      setCurrent((c) => (c ? { ...c, [who]: { ...c[who], banned: !person.banned } } : c));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const banButton = (who, person, label) => (person && person.uid !== user.uid ? (
    <button className={`tk-ban-btn ${person.banned ? 'undo' : ''}`} disabled={busy} onClick={() => toggleBan(who, person)}>
      {person.banned ? <><FaUndo /> Revogar banimento {label}</> : <><FaBan /> Banir {label}</>}
    </button>
  ) : null);

  const actions = current ? (
    <div className="tk-staff-actions">
      <span className="tk-staff-label">Status:</span>
      {Object.entries(TICKET_STATUS).map(([id, label]) => (
        <button key={id} className={`tk-status-btn ${current.status === id ? 'on' : ''}`} disabled={busy || current.status === id} onClick={() => changeStatus(id)}>
          {label}
        </button>
      ))}
      <span className="tk-ban-group">
        {current.category === 'jogador' && banButton('target', current.target, current.target?.nickname)}
        {/* pedido de revisão (Conta ou banimento) ou quem abriu o ticket se comportou mal */}
        {(current.category === 'conta' || current.author?.banned) && banButton('author', current.author, current.author?.nickname)}
      </span>
    </div>
  ) : null;

  return (
    <div className={`st ${selected ? 'has-selected' : ''}`}>
      <aside className="st-list">
        <AgentName name={supportName} onSaved={setSupportName} />
        <div className="st-filters">
          {STATUS_FILTERS.map((f) => (
            <button key={f.id} className={status === f.id ? 'on' : ''} onClick={() => setStatus(f.id)}>{f.label}</button>
          ))}
        </div>
        <div className="st-filters st-cats">
          <button className={!category ? 'on' : ''} onClick={() => setCategory(null)}>Tudo</button>
          {TICKET_CATEGORIES.map((c) => (
            <button key={c.id} className={category === c.id ? 'on' : ''} onClick={() => setCategory(c.id)} title={c.label}>
              {CATEGORY_ICON[c.id]} <span>{c.label.split(' ')[0]}</span>
            </button>
          ))}
        </div>

        {list === null && <p className="st-empty">Carregando...</p>}
        {list?.length === 0 && <p className="st-empty">Nenhum ticket aqui.</p>}
        <ul>
          {list?.map((t) => (
            <li key={t.id}>
              <button className={`st-item ${selected === t.id ? 'on' : ''} ${t.unreadByStaff ? 'unread' : ''}`} onClick={() => setSelected(t.id)}>
                <img src={t.author?.avatarImageUrl || DEFAULT_AVATAR} alt="" />
                <span className="st-item-text">
                  <strong>{t.subject}</strong>
                  <small>
                    #{t.id} · {t.author?.nickname || 'Jogador'}
                    {t.category === 'jogador' && t.target ? ` → ${t.target.nickname} (${playerReasonLabel(t.reason)})` : ''}
                  </small>
                  <small>{timeAgo(t.updatedAt)}</small>
                </span>
                <span className="st-item-side">
                  <span className="st-cat">{CATEGORY_ICON[t.category]}</span>
                  <StatusChip status={t.status} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className="st-detail">
        {selected ? (
          <>
            <button className="sp-back st-back" onClick={() => setSelected(null)}><FaChevronLeft /> Lista de tickets</button>
            <TicketThread key={selected} ticketId={selected} user={user} staff supportName={supportName} onLoaded={setCurrent} header={actions} />
          </>
        ) : (
          <p className="st-empty st-pick">Escolha um ticket na lista para ler e responder.</p>
        )}
      </section>
    </div>
  );
};

export default StaffTickets;
