import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaBan } from 'react-icons/fa';
import { supabase } from '../supabase';
import { getMyBanStatus, getMyTickets } from '../api';
import '../styles/BanBanner.css';

const fmt = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' });

// Faixa fixa para o jogador suspenso: motivo, prazo e o pedido de revisão.
// Não dá para fechar: só some quando o prazo acaba ou quando a moderação revoga.
// A página desce para a faixa não cobrir o conteúdo (variável --ban-h no <body>).
const BanBanner = ({ user }) => {
  const [ban, setBan] = useState(null);
  const [appeal, setAppeal] = useState(null); // ticket de revisão em aberto
  const boxRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const b = await getMyBanStatus();
      setBan(b);
      if (b) {
        const tickets = await getMyTickets(user.uid);
        setAppeal(tickets.find((t) => t.category === 'conta' && ['aberto', 'em_analise'].includes(t.status)) || null);
      }
    } catch {
      setBan(null);
    }
  }, [user.uid]);

  useEffect(() => {
    load();
    const channel = supabase
      .channel(`ban-status-${user.uid}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.uid}` }, (payload) => {
        if (['account_banned', 'account_unbanned', 'ticket_reply', 'ticket_status'].includes(payload.new?.kind)) load();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets', filter: `user_id=eq.${user.uid}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user.uid, load]);

  // banimento temporário: some sozinho quando o prazo acaba
  useEffect(() => {
    if (!ban?.until) return undefined;
    const ms = new Date(ban.until).getTime() - Date.now();
    if (ms <= 0) { load(); return undefined; }
    const t = setTimeout(load, Math.min(ms + 1000, 2 ** 31 - 1));
    return () => clearTimeout(t);
  }, [ban, load]);

  // empurra a página para baixo na altura da faixa
  useLayoutEffect(() => {
    const body = document.body;
    if (!ban || !boxRef.current) {
      body.classList.remove('has-ban-banner');
      body.style.removeProperty('--ban-h');
      return undefined;
    }
    const update = () => body.style.setProperty('--ban-h', `${boxRef.current?.offsetHeight || 0}px`);
    update();
    body.classList.add('has-ban-banner');
    const ro = new ResizeObserver(update);
    ro.observe(boxRef.current);
    return () => {
      ro.disconnect();
      body.classList.remove('has-ban-banner');
      body.style.removeProperty('--ban-h');
    };
  }, [ban, appeal]);

  if (!ban) return null;

  return (
    <div className="bb" role="alert" ref={boxRef}>
      <div className="bb-inner">
        <FaBan className="bb-icon" />
        <div className="bb-text">
          <strong>{ban.until ? `Sua conta está suspensa até ${fmt(ban.until)}` : 'Sua conta foi suspensa permanentemente'}</strong>
          <p><span>Motivo:</span> {ban.reason}</p>
          <p className="bb-muted">Enquanto durar a suspensão, você pode ver o site e falar com o suporte, mas não pode postar, comentar, curtir, mandar mensagens nem entrar na fila.</p>
        </div>
        {appeal ? (
          <Link to={`/suporte/${appeal.id}`} className="bb-appeal pending">
            Revisão em análise (#{appeal.id})
          </Link>
        ) : (
          <Link to="/suporte/novo?tipo=conta" className="bb-appeal">Pedir revisão</Link>
        )}
      </div>
    </div>
  );
};

export default BanBanner;
