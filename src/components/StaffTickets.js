import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { FaShieldAlt, FaBug, FaUserLock, FaQuestionCircle, FaBan, FaUndo, FaChevronLeft } from 'react-icons/fa';
import { supabase } from '../supabase';
import {
  getStaffTickets, setTicketStatus, modSetBanned, timeAgo, DEFAULT_AVATAR,
  TICKET_CATEGORIES, TICKET_STATUS, playerReasonLabel,
} from '../api';
import TicketThread, { StatusChip } from './TicketThread';
import { confirmDialog } from './Dialog';
import '../styles/Support.css';

const CATEGORY_ICON = { jogador: <FaShieldAlt />, bug: <FaBug />, conta: <FaUserLock />, outro: <FaQuestionCircle /> };
const STATUS_FILTERS = [
  { id: 'abertos', label: 'Abertos' },
  { id: 'resolvido', label: 'Resolvidos' },
  { id: 'fechado', label: 'Fechados' },
  { id: 'todos', label: 'Todos' },
];

// Painel do suporte (aba "Tickets" da Moderação)
const StaffTickets = ({ user, onUnreadChange, openTicket = null }) => {
  const [status, setStatus] = useState('abertos');
  const [category, setCategory] = useState(null);
  const [list, setList] = useState(null);
  const [selected, setSelected] = useState(openTicket);
  useEffect(() => { if (openTicket) { setSelected(openTicket); setStatus('todos'); } }, [openTicket]);
  const [current, setCurrent] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const rows = await getStaffTickets(status, category);
      setList(rows);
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

  const toggleBan = async () => {
    const target = current?.target;
    if (!target) return;
    const banning = !target.banned;
    if (banning && !(await confirmDialog({
      title: `Banir ${target.nickname}?`,
      message: `Motivo da denúncia: ${playerReasonLabel(current.reason)}. A conta não poderá postar, comentar, curtir, mandar mensagem nem entrar na fila.`,
      confirmLabel: 'Banir',
      danger: true,
    }))) return;
    setBusy(true);
    try {
      await modSetBanned(target.uid, banning);
      toast.success(banning ? `${target.nickname} foi banido.` : `${target.nickname} foi desbanido.`);
      setCurrent((c) => (c ? { ...c, target: { ...c.target, banned: banning } } : c));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const actions = current ? (
    <div className="tk-staff-actions">
      <span className="tk-staff-label">Status:</span>
      {Object.entries(TICKET_STATUS).map(([id, label]) => (
        <button key={id} className={`tk-status-btn ${current.status === id ? 'on' : ''}`} disabled={busy || current.status === id} onClick={() => changeStatus(id)}>
          {label}
        </button>
      ))}
      {current.category === 'jogador' && current.target && current.target.uid !== user.uid && (
        <button className={`tk-ban-btn ${current.target.banned ? 'undo' : ''}`} disabled={busy} onClick={toggleBan}>
          {current.target.banned ? <><FaUndo /> Desbanir {current.target.nickname}</> : <><FaBan /> Banir {current.target.nickname}</>}
        </button>
      )}
    </div>
  ) : null;

  return (
    <div className={`st ${selected ? 'has-selected' : ''}`}>
      <aside className="st-list">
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
            <TicketThread key={selected} ticketId={selected} user={user} staff onLoaded={setCurrent} header={actions} />
          </>
        ) : (
          <p className="st-empty st-pick">Escolha um ticket na lista para ler e responder.</p>
        )}
      </section>
    </div>
  );
};

export default StaffTickets;
