import React, { useCallback, useEffect, useRef, useState, lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'react-toastify';
import { FaMicrophone, FaMicrophoneSlash, FaCopy, FaCheck, FaTimes } from 'react-icons/fa';
import Header from '../components/Header';
import { supabase } from '../supabase';
import { setTabTitle, setTabIcon } from '../tabBadge';
import { getQueueStats, queueJoin, queuePoll, queueLeave, matchRespond, getMatchWithOpponent, DEFAULT_AVATAR } from '../api';
import '../styles/QueuePage.css';

const NexusScene = lazy(() => import('../components/NexusScene'));

const EASE = [0.7, 0, 0.2, 1];
const ACCEPT_SECONDS = 20;

const ROLES = [
  { id: 'Top', label: 'Topo' },
  { id: 'Jungle', label: 'Selva' },
  { id: 'Mid', label: 'Meio' },
  { id: 'ADC', label: 'Atirador' },
  { id: 'Support', label: 'Suporte' },
  { id: 'Fill', label: 'Qualquer' },
];
// Pede permissão de notificação ao entrar na fila (o navegador exige um clique do usuário)
const askNotificationPermission = () => {
  try {
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
  } catch { /* ignora */ }
};

// Toque curto de "duo encontrado" gerado com Web Audio, sem arquivo de som
const playMatchSound = () => {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [[659, 0], [880, 0.16], [1175, 0.32]].forEach(([freq, at]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + at);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.45);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + at);
      osc.stop(ctx.currentTime + at + 0.5);
    });
    setTimeout(() => ctx.close(), 1200);
  } catch { /* sem áudio */ }
};

const roleLabel = (id) => ROLES.find((r) => r.id === id)?.label || id;

const MOODS = [
  { id: 'tryhard', label: 'Tryhard', text: 'Quero subir. Foco total, call e objetivo.' },
  { id: 'casual', label: 'De boa', text: 'Jogar bem, mas sem estresse.' },
  { id: 'tilt', label: 'Sair do tilt', text: 'Vim de derrotas e quero virar a maré com calma.' },
];
const moodLabel = (id) => MOODS.find((m) => m.id === id)?.label || id;

const TIPS = [
  'Pode deixar esta aba aberta: quando o duo aparecer, o título da aba muda.',
  'Você tem 20 segundos para aceitar quando o duo for encontrado.',
  'A fila prioriza quem está na mesma fase que você: subindo ou saindo de derrotas.',
  'Depois do duo formado, vocês viram amigos e podem conversar pelo chat.',
];

const QUEUES = [
  { id: 'solo', label: 'Solo/Duo', text: 'Ranqueada. Elo a até 1 tier.', ranked: true },
  { id: 'flex', label: 'Flex', text: 'Ranqueada flexível. Elo a até 1 tier.', ranked: true },
  { id: 'normal', label: 'Normal', text: 'Escolha alternada, sem PDL em jogo.', ranked: false },
  { id: 'aram', label: 'ARAM', text: 'Uma rota, campeão aleatório. Sem escolha de rota.', ranked: false },
];
const queueLabel = (id) => QUEUES.find((q) => q.id === id)?.label || id;

const formatTimer = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Ícone da aba enquanto está na fila: a logo dentro de um anel arcano que se completa a cada minuto
const queueFavicon = (secs) => {
  const r = 29;
  const len = 2 * Math.PI * r;
  const fill = ((secs % 60) / 60) * len;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">`
    + `<circle cx="32" cy="32" r="${r}" fill="#0b1424" stroke="#1d2f4b" stroke-width="5"/>`
    + `<circle cx="32" cy="32" r="${r}" fill="none" stroke="#4fd6e3" stroke-width="5" stroke-linecap="round" `
    + `stroke-dasharray="${fill.toFixed(1)} ${len.toFixed(1)}" transform="rotate(-90 32 32)"/>`
    + `<path d="M19 40 32 29l13 11-4.2 3.7L32 36l-8.8 7.7Z" fill="#4fd6e3"/>`
    + `<path d="M19 29 32 18l13 11-4.2 3.7L32 25l-8.8 7.7Z" fill="#d4af6a"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

// ---------------------------------------------------------------- configuração
const QueueSetup = ({ user, onJoin, busy }) => {
  const form = user.riot?.recentForm;
  const suggested = form?.streakType === 'L' && form.streak >= 2 ? 'tilt' : form?.streakType === 'W' && form.streak >= 2 ? 'tryhard' : 'casual';
  const [queueType, setQueueType] = useState('solo');
  const [myRole, setMyRole] = useState(user.roles?.primary || 'Mid');
  const [wantedRole, setWantedRole] = useState('Fill');
  const [mood, setMood] = useState(suggested);
  const [mic, setMic] = useState(false);

  const rank = queueType === 'flex' ? user.eloFlex : user.eloSoloQ;
  const isAram = queueType === 'aram';
  const mode = QUEUES.find((q) => q.id === queueType);

  // estatísticas da fila (setup.sql, seção 10), atualizadas a cada 15s
  const [stats, setStats] = useState(null);
  useEffect(() => {
    let alive = true;
    const load = () => getQueueStats().then((st) => { if (alive) setStats(st); }).catch(() => {});
    load();
    const t = setInterval(load, 15000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  const totalInQueue = stats ? Object.values(stats.in_queue || {}).reduce((a, b) => a + b, 0) : 0;
  // espera típica do modo escolhido; sem dados suficientes do modo, usa a geral
  const modeWait = stats?.wait?.[queueType] ?? stats?.wait_all ?? null;

  return (
    <motion.form
      className="qs"
      onSubmit={(e) => {
        e.preventDefault();
        // no ARAM não existem rotas
        onJoin({ queueType, myRole: isAram ? 'Fill' : myRole, wantedRole: isAram ? 'Fill' : wantedRole, mood, mic });
      }}
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -24 }}
      transition={{ duration: 0.5, ease: EASE }}
    >
      <header className="qs-head">
        <h1>Fila de duo</h1>
        <p>Diga como quer jogar. A fila junta você com alguém do seu elo, na rota que falta e no mesmo momento.</p>
      </header>

      {stats && (
        <ul className="qs-stats" aria-label="Estatísticas da fila">
          <li><strong>{totalInQueue}</strong><span>{totalInQueue === 1 ? 'jogador na fila agora' : 'jogadores na fila agora'}</span></li>
          <li><strong>{stats.duos_24h}</strong><span>duos nas últimas 24 horas</span></li>
          <li><strong>{stats.duos_7d}</strong><span>duos nos últimos 7 dias</span></li>
          <li title="Metade dos jogadores recebeu uma proposta de duo em até esse tempo, nos últimos 7 dias.">
            <strong>{modeWait != null ? `~${formatTimer(modeWait)}` : '—'}</strong>
            <span>
              {modeWait == null ? 'espera típica: poucos dados ainda'
                : stats.wait?.[queueType] != null ? `espera típica no ${mode?.label}` : 'espera típica na fila'}
            </span>
          </li>
        </ul>
      )}

      <div className="qs-grid">
        <section className="qs-block qs-wide">
          <h2>Modo de jogo</h2>
          <div className="qs-modes">
            {QUEUES.map((q) => (
              <button type="button" key={q.id} className={queueType === q.id ? 'on' : ''} onClick={() => setQueueType(q.id)}>
                <strong>{q.label}</strong>
                <span>{q.text}</span>
                {(stats?.in_queue?.[q.id] > 0 || stats?.wait?.[q.id] != null) && (
                  <span className="qs-mode-meta">
                    {stats.in_queue?.[q.id] > 0 && <em className="qs-mode-live">{stats.in_queue[q.id]} na fila</em>}
                    {stats.wait?.[q.id] != null && <em className="qs-mode-wait">~{formatTimer(stats.wait[q.id])} de espera</em>}
                  </span>
                )}
              </button>
            ))}
          </div>
          <p className="qs-note">
            {mode.ranked ? 'Seu elo nesta fila: ' : 'Elo de referência (Solo/Duo): '}
            <strong>{rank || 'Sem elo'}</strong>
            {!mode.ranked && ` · aceita até ${queueType === 'aram' ? 3 : 2} tiers de diferença`}
          </p>
        </section>

        <section className="qs-block">
          <h2>Microfone</h2>
          <button type="button" className={`qs-mic ${mic ? 'on' : ''}`} onClick={() => setMic(!mic)} aria-pressed={mic}>
            {mic ? <FaMicrophone /> : <FaMicrophoneSlash />} {mic ? 'Uso call' : 'Sem call'}
          </button>
        </section>

        {!isAram && <section className="qs-block qs-wide">
          <h2>Eu jogo de</h2>
          <div className="qs-roles">
            {ROLES.map((r) => (
              <button type="button" key={r.id} className={myRole === r.id ? 'on' : ''} onClick={() => setMyRole(r.id)}>{r.label}</button>
            ))}
          </div>
        </section>}

        {!isAram && <section className="qs-block qs-wide">
          <h2>Quero um duo de</h2>
          <div className="qs-roles">
            {ROLES.map((r) => (
              <button type="button" key={r.id} className={wantedRole === r.id ? 'on' : ''} onClick={() => setWantedRole(r.id)}>{r.label}</button>
            ))}
          </div>
        </section>}

        <section className="qs-block qs-wide">
          <h2>Clima da partida</h2>
          <div className="qs-moods">
            {MOODS.map((m) => (
              <button type="button" key={m.id} className={mood === m.id ? 'on' : ''} onClick={() => setMood(m.id)}>
                <strong>{m.label}</strong>
                <span>{m.text}</span>
                {m.id === suggested && form?.streak >= 2 && (
                  <em>Sugerido: {form.streak} {form.streakType === 'W' ? 'vitórias' : 'derrotas'} seguidas</em>
                )}
              </button>
            ))}
          </div>
        </section>
      </div>

      <button className="hx-button qs-go" disabled={busy}>{busy ? 'Entrando' : 'Entrar na fila'}</button>
    </motion.form>
  );
};

// ---------------------------------------------------------------- procurando
const QueueSearching = ({ state, onLeave, busy }) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const waited = state.joined_at ? Math.max(0, (now - new Date(state.joined_at).getTime()) / 1000) : 0;
  const tip = TIPS[Math.floor(waited / 8) % TIPS.length];
  const others = Math.max(0, (state.in_queue || 1) - 1);

  return (
    <motion.section className="qsearch" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }}>
      {/* Nexus ocupa o fundo inteiro, com as bordas sumindo no escuro */}
      <div className="qsearch-stage" aria-hidden="true">
        <Suspense fallback={null}><NexusScene centered /></Suspense>
      </div>

      <div className="qsearch-center">
        <motion.p className="qsearch-title" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3, duration: 0.6, ease: EASE }}>
          Procurando duo
        </motion.p>
        <p className="qsearch-time" aria-live="off">{formatTimer(waited)}</p>
        <div className="qsearch-dots" aria-hidden="true"><i /><i /><i /></div>
      </div>

      <motion.div className="qsearch-panel" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.7, ease: EASE }}>
        <ul className="qsearch-chips">
          <li><small>Modo</small>{queueLabel(state.queue_type)}</li>
          {state.queue_type !== 'aram' && (
            <>
              <li><small>Você</small>{roleLabel(state.my_role)}</li>
              <li className="link" aria-hidden="true">+</li>
              <li><small>Procura</small>{roleLabel(state.wanted_role)}</li>
            </>
          )}
          <li><small>Clima</small>{moodLabel(state.mood)}</li>
        </ul>

        <p className="qsearch-count">
          {others > 0
            ? <><strong>{others}</strong> {others === 1 ? 'outro jogador' : 'outros jogadores'} nesta fila agora</>
            : 'Você é o primeiro da fila. O duo aparece aqui assim que alguém compatível entrar.'}
        </p>

        <AnimatePresence mode="wait">
          <motion.p key={waited > 60 ? 'relax' : tip} className="qsearch-tip" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
            {waited > 60 ? 'Já passou 1 minuto: a fila agora também aceita duos com outro clima de partida.' : tip}
          </motion.p>
        </AnimatePresence>

        <button className="qsearch-leave" onClick={onLeave} disabled={busy}>Sair da fila</button>
      </motion.div>
    </motion.section>
  );
};

// ---------------------------------------------------------------- card do outro jogador
// selo de reputação: % de avaliações positivas depois dos duos
const Reputation = ({ positive, total }) => {
  if (!total) return <p className="qm-rep none">Ainda sem avaliações: seja o primeiro a avaliar depois do duo.</p>;
  const pct = Math.round((positive / total) * 100);
  const tier = total < 3 ? 'new' : pct >= 80 ? 'great' : pct >= 50 ? 'ok' : 'bad';
  const label = { new: 'Poucas avaliações', great: 'Duo recomendado', ok: 'Avaliações mistas', bad: 'Avaliações ruins' }[tier];
  return (
    <div className={`qm-rep ${tier}`} role="img" aria-label={`${pct}% de avaliações positivas em ${total}`}>
      <div className="qm-rep-bar"><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: pct / 100 }} transition={{ duration: 0.9, ease: EASE, delay: 0.3 }} /></div>
      <span><strong>{pct}%</strong> recomendariam · {label}</span>
    </div>
  );
};

const OpponentCard = ({ match }) => {
  const o = match.opponent;
  const fb = match.opponentFeedback || {};
  const total = Object.values(fb).reduce((a, b) => a + b, 0);
  const positive = (fb.bomCompanheiro || 0) + (fb.estrategico || 0) + (fb.jogouMuito || 0);
  const form = o?.riot?.recentForm;
  if (!o) return null;
  return (
    <div className="qm-card">
      <div className="qm-avatar"><img src={o.avatarImageUrl || DEFAULT_AVATAR} alt="" /></div>
      <h3>{o.nickname}</h3>
      {o.riot && <p className="qm-riot">{o.riot.gameName}#{o.riot.tagLine}</p>}
      <div className="qm-stats">
        <span><small>Elo</small>{match.queue_type === 'flex' ? o.eloFlex : o.eloSoloQ}</span>
        <span><small>Rotas</small>{[o.roles?.primary, o.roles?.secondary].filter(Boolean).map(roleLabel).join(' e ') || 'Não informou'}</span>
        <span><small>Avaliações</small>{total || 'Nenhuma'}</span>
      </div>
      <Reputation positive={positive} total={total} />
      {form?.results?.length > 0 && (
        <div className="qm-form">
          {form.results.map((r, i) => <i key={i} className={r}>{r === 'W' ? 'V' : 'D'}</i>)}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------- duo encontrado
const QueueMatch = ({ match, onRespond, busy }) => {
  const created = new Date(match.created_at).getTime();
  const [left, setLeft] = useState(ACCEPT_SECONDS);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, ACCEPT_SECONDS - (Date.now() - created) / 1000));
    tick();
    const t = setInterval(tick, 200);
    return () => clearInterval(t);
  }, [created]);
  const RING = 2 * Math.PI * 46;

  return (
    <motion.div className="qm-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="qm" initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.5, ease: EASE }}>
        <motion.h2 className="qm-title" initial={{ letterSpacing: '0.4em', opacity: 0 }} animate={{ letterSpacing: '0.04em', opacity: 1 }} transition={{ duration: 0.8, ease: EASE }}>
          Duo encontrado
        </motion.h2>
        <OpponentCard match={match} />

        {match.iAccepted ? (
          <p className="qm-wait">Você aceitou. Esperando {match.opponent?.nickname || 'o outro jogador'} responder.</p>
        ) : (
          <div className="qm-actions">
            <button className="qm-accept" onClick={() => onRespond(true)} disabled={busy}>
              <svg viewBox="0 0 100 100" className="qm-ring" aria-hidden="true">
                <circle cx="50" cy="50" r="46" className="qm-ring-track" />
                <circle cx="50" cy="50" r="46" className="qm-ring-fill" strokeDasharray={RING} strokeDashoffset={RING * (1 - left / ACCEPT_SECONDS)} />
              </svg>
              <span><FaCheck /> Aceitar</span>
              <small>{Math.ceil(left)}s</small>
            </button>
            <button className="qm-decline" onClick={() => onRespond(false)} disabled={busy}><FaTimes /> Recusar</button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
};

// ---------------------------------------------------------------- duo formado
const QueueAccepted = ({ match, onAgain }) => {
  const [copied, setCopied] = useState(false);
  const o = match.opponent;
  const riotId = o?.riot ? `${o.riot.gameName}#${o.riot.tagLine}` : o?.nickname;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(riotId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Não foi possível copiar. Selecione o nome e copie manualmente.');
    }
  };
  return (
    <motion.section className="qdone" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.6, ease: EASE }}>
      <h1>Duo formado</h1>
      <p>Vocês agora são amigos no DuoUp e já podem conversar pelo chat. Adicione no LoL e chame para a partida. Daqui a 15 minutos o DuoUp pergunta como foi jogar juntos.</p>
      <OpponentCard match={match} />
      <div className="qdone-id">
        <span>{riotId}</span>
        <button className="hx-button" onClick={copy}>{copied ? <><FaCheck /> Copiado</> : <><FaCopy /> Copiar Riot ID</>}</button>
      </div>
      <div className="qdone-links">
        <Link to={`/profile/${o?.uid}`}>Ver perfil completo</Link>
        <button onClick={onAgain}>Procurar outro duo</button>
      </div>
    </motion.section>
  );
};

// ---------------------------------------------------------------- página
const QueuePage = ({ user }) => {
  const [state, setState] = useState(null); // resposta do queue_poll
  const [match, setMatch] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dismissedAccepted, setDismissedAccepted] = useState(null);
  const lastStatus = useRef(null);

  const apply = useCallback(async (s) => {
    setState(s);
    if (s?.match_id && (s.status === 'matched' || s.status === 'accepted')) {
      const m = await getMatchWithOpponent(s.match_id, user.uid);
      setMatch(m);
    } else {
      setMatch(null);
    }
    if (lastStatus.current === 'matched' && s?.status === 'searching') toast.info('A proposta não foi aceita a tempo. Você voltou para a fila.');
    lastStatus.current = s?.status;
  }, [user.uid]);

  const poll = useCallback(async () => {
    try { await apply(await queuePoll()); } catch (err) { console.error(err); }
  }, [apply]);

  useEffect(() => { poll(); }, [poll]);

  // abas em segundo plano têm timers desacelerados: ao voltar para a aba, consulta na hora
  useEffect(() => {
    const onVisible = () => { if (!document.hidden) poll(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [poll]);

  // aviso em tempo real: quando um duo é criado, aceito ou recusado, o banco avisa na hora,
  // mesmo com a aba escondida (o Chrome desacelera timers, mas não a conexão do Realtime)
  const inQueue = !!state && ['searching', 'matched'].includes(state.status);
  useEffect(() => {
    if (!inQueue) return undefined;
    const onChange = () => poll();
    const channel = supabase
      .channel(`queue-${user.uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'duo_matches', filter: `player_a=eq.${user.uid}` }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'duo_matches', filter: `player_b=eq.${user.uid}` }, onChange)
      .subscribe((status) => { if (status === 'SUBSCRIBED') poll(); });
    return () => { supabase.removeChannel(channel); };
  }, [inQueue, user.uid, poll]);

  // reserva: se o Realtime cair, a consulta a cada 3s continua garantindo o duo
  useEffect(() => {
    if (!state || !['searching', 'matched'].includes(state.status)) return undefined;
    const t = setInterval(poll, 3000);
    return () => clearInterval(t);
  }, [state, poll]);

  // som, título piscando e notificação do navegador quando o duo aparece
  useEffect(() => {
    if (state?.status !== 'matched') return undefined;
    playMatchSound();
    let notif = null;
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
      try {
        notif = new Notification('Duo encontrado!', { body: `Você tem ${ACCEPT_SECONDS} segundos para aceitar.`, icon: '/logo192.png', tag: 'duoup-match', requireInteraction: true });
        notif.onclick = () => { window.focus(); notif.close(); };
      } catch { /* alguns navegadores só permitem via service worker */ }
    }
    let on = true;
    setTabTitle('Duo encontrado! | DuoUp');
    const t = setInterval(() => {
      on = !on;
      setTabTitle(on ? 'Duo encontrado! | DuoUp' : `Aceite em até ${ACCEPT_SECONDS}s | DuoUp`);
    }, 900);
    return () => { clearInterval(t); setTabTitle(null); notif?.close(); };
  }, [state?.status]);

  // na fila: a aba mostra o tempo de espera no título e um ícone com o anel de progresso
  const joinedAt = state?.status === 'searching' ? state.joined_at : null;
  useEffect(() => {
    if (!joinedAt) return undefined;
    const start = new Date(joinedAt).getTime();
    const tick = () => {
      const secs = Math.max(0, (Date.now() - start) / 1000);
      setTabTitle(`Na fila ${formatTimer(secs)} | DuoUp`);
      setTabIcon(queueFavicon(secs));
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => {
      clearInterval(t);
      setTabTitle(null);
      setTabIcon(null);
    };
  }, [joinedAt]);

  const act = async (fn) => {
    setBusy(true);
    try { await apply(await fn()); } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };

  const linked = !!user?.riot;
  const showAccepted = state?.status === 'accepted' && match && dismissedAccepted !== match.id;

  return (
    <div className="queue-page">
      <Header user={user} />
      <main className="queue-main">
        {!state ? (
          <div className="queue-loading">Carregando fila</div>
        ) : !linked ? (
          <section className="queue-locked">
            <h1>Vincule sua conta Riot</h1>
            <p>A fila usa seu elo e suas últimas partidas direto do LoL. Assim ninguém entra mentindo o elo.</p>
            <Link to={`/profile/${user.uid}`} className="hx-button">Ir para o meu perfil</Link>
          </section>
        ) : (
          <AnimatePresence mode="wait">
            {showAccepted ? (
              <QueueAccepted key="accepted" match={match} onAgain={() => setDismissedAccepted(match.id)} />
            ) : state.status === 'searching' || state.status === 'matched' ? (
              <QueueSearching key="searching" state={state} busy={busy} onLeave={() => act(queueLeave)} />
            ) : (
              <QueueSetup key="setup" user={user} busy={busy} onJoin={(opts) => { askNotificationPermission(); act(() => queueJoin(opts)); }} />
            )}
          </AnimatePresence>
        )}
      </main>

      <AnimatePresence>
        {state?.status === 'matched' && match && (
          <QueueMatch key={match.id} match={match} busy={busy} onRespond={(accept) => act(() => matchRespond(match.id, accept))} />
        )}
      </AnimatePresence>
    </div>
  );
};

export default QueuePage;
