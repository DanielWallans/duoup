import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { FaBell, FaHeart, FaComment, FaUserPlus, FaUserCheck, FaUserFriends, FaHeadset, FaShieldAlt, FaBan, FaUndo } from 'react-icons/fa';
import { LogoMark } from './Logo';
import { supabase } from '../supabase';
import { setTabCount } from '../tabBadge';
import { getNotifications, markNotificationsRead, clearNotifications, timeAgo, DEFAULT_AVATAR } from '../api';
import '../styles/NotificationBell.css';

const KINDS = {
  like: { icon: <FaHeart />, text: 'curtiu seu post', to: (n) => (n.postId ? `/home?post=${n.postId}` : '/home') },
  comment: { icon: <FaComment />, text: 'comentou no seu post', to: (n) => (n.postId ? `/home?post=${n.postId}` : '/home') },
  friend_request: { icon: <FaUserPlus />, text: 'quer ser seu amigo', to: (n) => `/profile/${n.actor?.uid}` },
  friend_accepted: { icon: <FaUserCheck />, text: 'aceitou seu pedido de amizade', to: (n) => `/profile/${n.actor?.uid}` },
  duo_formed: { icon: <FaUserFriends />, text: 'formou um duo com você', to: (n) => `/profile/${n.actor?.uid}` },
  // do suporte: aparecem como "Suporte DuoUp", nunca com o nick de quem moderou
  ticket_reply: { icon: <FaHeadset />, staff: true, text: 'respondeu seu ticket', to: (n) => `/suporte/${n.ticketId}` },
  ticket_status: { icon: <FaHeadset />, staff: true, text: 'atualizou o status do seu ticket', to: (n) => `/suporte/${n.ticketId}` },
  ticket_new: { icon: <FaHeadset />, text: 'abriu um ticket no suporte', to: (n) => `/moderacao?ticket=${n.ticketId}` },
  ticket_player_reply: { icon: <FaHeadset />, text: 'respondeu num ticket', to: (n) => `/moderacao?ticket=${n.ticketId}` },
  account_banned: { icon: <FaBan />, staff: true, text: 'suspendeu sua conta. Veja o motivo e o prazo no aviso do site.', to: () => '/suporte/novo?tipo=conta' },
  account_unbanned: { icon: <FaUndo />, staff: true, text: 'revogou a suspensão da sua conta. Bem-vindo de volta!', to: () => '/home' },
  report_resolved: { icon: <FaShieldAlt />, staff: true, text: 'analisou sua denúncia: o conteúdo foi removido. Obrigado!', to: () => '/home' },
};

// Sino do cabeçalho: notificações chegam na hora pelo Realtime (setup.sql, seção 10)
const NotificationBell = ({ user }) => {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [ring, setRing] = useState(0);
  const boxRef = useRef(null);

  const load = useCallback(async () => {
    try { setItems(await getNotifications()); } catch { /* seção 10 do SQL ainda não rodada */ }
  }, []);

  useEffect(() => {
    load();
    const channel = supabase
      .channel(`notifications-${user.uid}-${Math.random().toString(36).slice(2, 7)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.uid}` }, () => {
        load();
        setRing((r) => r + 1);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user.uid, load]);

  // fecha ao clicar fora
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const unread = items.filter((n) => !n.read).length;

  // conta também no título e no ícone da aba
  useEffect(() => {
    setTabCount('notificacoes', unread);
  }, [unread]);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && unread > 0) {
      try {
        await markNotificationsRead();
        // mantém o destaque das novas enquanto o painel está aberto; o contador some
        setItems((list) => list.map((n) => ({ ...n, read: true, fresh: !n.read })));
      } catch { /* ignora */ }
    }
  };

  const go = (n) => {
    setOpen(false);
    navigate(KINDS[n.kind]?.to(n) || '/home');
  };

  const clear = async () => {
    try { await clearNotifications(user.uid); setItems([]); } catch { /* ignora */ }
  };

  return (
    <div className="nb" ref={boxRef}>
      <button
        className={`nb-btn ${unread ? 'has' : ''}`}
        onClick={toggle}
        aria-label={unread ? `Notificações: ${unread} novas` : 'Notificações'}
        aria-expanded={open}
      >
        <motion.span key={ring} className="nb-bell" animate={ring ? { rotate: [0, -18, 16, -10, 6, 0] } : {}} transition={{ duration: 0.7 }}>
          <FaBell />
        </motion.span>
        {unread > 0 && <span className="nb-badge">{unread > 9 ? '9+' : unread}</span>}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="nb-panel hx-panel"
            initial={{ opacity: 0, y: -8, clipPath: 'inset(0 0 100% 0)' }}
            animate={{ opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0)' }}
            exit={{ opacity: 0, y: -8, clipPath: 'inset(0 0 100% 0)' }}
            transition={{ duration: 0.25, ease: [0.7, 0, 0.2, 1] }}
          >
            <div className="nb-head">
              <strong>Notificações</strong>
              {items.length > 0 && <button className="nb-clear" onClick={clear}>Limpar</button>}
            </div>
            {items.length === 0 ? (
              <p className="nb-empty">Nada por aqui ainda. Curtidas, comentários, pedidos de amizade e duos formados aparecem aqui.</p>
            ) : (
              <ul className="nb-list">
                {items.map((n) => {
                  const k = KINDS[n.kind] || KINDS.like;
                  return (
                    <li key={n.id}>
                      <button className={`nb-item ${n.fresh ? 'fresh' : ''}`} onClick={() => go(n)}>
                        <span className="nb-avatar">
                          {k.staff ? <LogoMark size={38} /> : <img src={n.actor?.avatarImageUrl || DEFAULT_AVATAR} alt="" />}
                          <span className={`nb-kind k-${n.kind}`}>{k.icon}</span>
                        </span>
                        <span className="nb-text">
                          <span><strong>{k.staff ? 'Suporte DuoUp' : n.actor?.nickname || 'Alguém'}</strong> {k.text}</span>
                          <small>{timeAgo(n.createdAt)}</small>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default NotificationBell;
