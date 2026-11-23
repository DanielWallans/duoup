import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { FaSearch, FaTimes, FaCheckCircle } from 'react-icons/fa';
import { searchPlayers, DEFAULT_AVATAR } from '../api';
import '../styles/PlayerSearch.css';

// Busca de jogadores no cabeçalho: por nickname ou Riot ID (Nome#TAG)
const PlayerSearch = () => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const [results, setResults] = useState(null); // null = ainda não buscou
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef(null);
  const inputRef = useRef(null);

  // espera a pessoa parar de digitar antes de buscar
  useEffect(() => {
    const t = term.trim();
    if (t.replace('#', '').length < 2) { setResults(null); setLoading(false); return undefined; }
    setLoading(true);
    let alive = true;
    const timer = setTimeout(async () => {
      try {
        const r = await searchPlayers(t);
        if (alive) { setResults(r); setActive(0); }
      } catch {
        if (alive) setResults([]);
      } finally {
        if (alive) setLoading(false);
      }
    }, 250);
    return () => { alive = false; clearTimeout(timer); };
  }, [term]);

  useEffect(() => {
    if (!open) return undefined;
    setTimeout(() => inputRef.current?.focus(), 30);
    const onDown = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const close = () => { setOpen(false); setTerm(''); setResults(null); };

  const go = (p) => {
    if (!p) return;
    close();
    navigate(`/profile/${p.uid}`);
  };

  const onKey = (e) => {
    if (e.key === 'Escape') close();
    if (!results?.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => (i + 1) % results.length); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => (i - 1 + results.length) % results.length); }
    if (e.key === 'Enter') { e.preventDefault(); go(results[active]); }
  };

  return (
    <div className="ps" ref={boxRef}>
      <button className="ps-toggle" onClick={() => (open ? close() : setOpen(true))} aria-label="Buscar jogadores" aria-expanded={open}>
        {open ? <FaTimes /> : <FaSearch />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="ps-panel hx-panel"
            initial={{ opacity: 0, y: -8, clipPath: 'inset(0 0 100% 0)' }}
            animate={{ opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0)' }}
            exit={{ opacity: 0, y: -8, clipPath: 'inset(0 0 100% 0)' }}
            transition={{ duration: 0.25, ease: [0.7, 0, 0.2, 1] }}
          >
            <label className="ps-field">
              <FaSearch aria-hidden="true" />
              <input
                ref={inputRef}
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                onKeyDown={onKey}
                placeholder="Nickname ou Riot ID (Nome#TAG)"
                aria-label="Buscar jogador por nickname ou Riot ID"
                autoComplete="off"
                spellCheck="false"
                maxLength={40}
              />
            </label>

            {results === null && !loading && (
              <p className="ps-hint">Digite pelo menos 2 letras para encontrar alguém e abrir o perfil.</p>
            )}
            {loading && results === null && <p className="ps-hint">Procurando...</p>}
            {results?.length === 0 && !loading && <p className="ps-hint">Nenhum invocador com esse nome.</p>}

            {results?.length > 0 && (
              <ul className="ps-list" role="listbox">
                {results.map((p, i) => (
                  <li key={p.uid} role="option" aria-selected={i === active}>
                    <button className={`ps-item ${i === active ? 'on' : ''}`} onMouseEnter={() => setActive(i)} onClick={() => go(p)}>
                      <img src={p.avatarImageUrl || DEFAULT_AVATAR} alt="" />
                      <span className="ps-text">
                        <strong>{p.nickname}{p.riotId && <FaCheckCircle className="ps-verified" title="Conta Riot verificada" />}</strong>
                        <small>{p.riotId || 'Conta Riot não vinculada'}</small>
                      </span>
                      {p.eloSoloQ && <span className="ps-elo">{p.eloSoloQ}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default PlayerSearch;
