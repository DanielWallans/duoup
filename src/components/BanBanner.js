import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaBan, FaChevronDown } from 'react-icons/fa';
import { supabase } from '../supabase';
import { getMyBanStatus } from '../api';
import '../styles/BanBanner.css';

const fmt = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' });

// Faixa para o jogador suspenso: motivo, prazo e o caminho para pedir revisão.
// Atualiza na hora quando a moderação bane ou revoga (notificação no Realtime).
const BanBanner = ({ user }) => {
  const [ban, setBan] = useState(null);
  const [open, setOpen] = useState(true);

  const load = useCallback(() => {
    getMyBanStatus().then(setBan).catch(() => setBan(null));
  }, []);

  useEffect(() => {
    load();
    const channel = supabase
      .channel(`ban-status-${user.uid}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.uid}` }, (payload) => {
        if (['account_banned', 'account_unbanned'].includes(payload.new?.kind)) { setOpen(true); load(); }
      })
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

  if (!ban) return null;

  return (
    <div className={`bb ${open ? '' : 'collapsed'}`} role="alert">
      <button className="bb-toggle" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <FaBan />
        <strong>{ban.until ? `Sua conta está suspensa até ${fmt(ban.until)}` : 'Sua conta foi suspensa permanentemente'}</strong>
        <FaChevronDown className="bb-chev" />
      </button>
      {open && (
        <div className="bb-body">
          <p><span>Motivo:</span> {ban.reason}</p>
          <p className="bb-muted">
            Enquanto durar a suspensão, você não pode postar, comentar, curtir, mandar mensagens nem entrar na fila.
            Você ainda pode ver o site e falar com o suporte.
          </p>
          <Link to="/suporte/novo?tipo=conta" className="bb-appeal">Acha que foi um engano? Pedir revisão</Link>
        </div>
      )}
    </div>
  );
};

export default BanBanner;
