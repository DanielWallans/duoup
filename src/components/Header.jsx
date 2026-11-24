import React, { useState } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '../supabase';
import { motion, AnimatePresence } from 'framer-motion';
import { FaSignOutAlt, FaBug, FaHeadset } from 'react-icons/fa';
import { openReportProblem, reportProblemAvailable } from './ReportProblem';
import { DEFAULT_AVATAR } from '../api';
import Logo from './Logo';
import NotificationBell from './NotificationBell';
import PlayerSearch from './PlayerSearch';
import '../styles/Header.css';

const Header = ({ user }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [isDropdownOpen, setDropdownOpen] = useState(false);

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) console.error('Erro ao fazer logout:', error);
    navigate('/login');
  };

  // short: rótulo usado em telas pequenas
  const links = [{ to: '/home', label: 'Feed', short: 'Feed' }];
  if (user) {
    links.push({ to: '/fila', label: 'Fila de duo', short: 'Fila' });
    links.push({ to: `/profile/${user.uid}`, label: 'Meu perfil', short: 'Perfil' });
    if (user.isAdmin) links.push({ to: '/moderacao', label: 'Moderação', short: 'Mod' });
  }

  return (
    <header className="hx-header">
      <Link to="/home" className="hx-brand" aria-label="DuoUp, ir para o início">
        <Logo size={34} />
      </Link>

      <nav className="hx-nav" aria-label="Principal">
        {links.map(({ to, label, short }) => {
          const active = location.pathname === to;
          return (
            <NavLink key={to} to={to} className={`hx-nav-link ${active ? 'active' : ''}`} aria-label={label}>
              <span className="hx-label-long">{label}</span>
              <span className="hx-label-short" aria-hidden="true">{short}</span>
              {active && <motion.span layoutId="hx-nav-mark" className="hx-nav-mark" />}
            </NavLink>
          );
        })}
      </nav>

      <div className="hx-actions">
        {user && user.nickname ? (
          <>
            <PlayerSearch />
            <NotificationBell user={user} />
            <button className="hx-user" onClick={() => setDropdownOpen(!isDropdownOpen)} aria-expanded={isDropdownOpen}>
              <img src={user.avatarImageUrl || DEFAULT_AVATAR} alt="" />
              <span>{user.nickname}</span>
            </button>
            <AnimatePresence>
              {isDropdownOpen && (
                <motion.div
                  className="hx-dropdown hx-panel"
                  initial={{ opacity: 0, y: -8, clipPath: 'inset(0 0 100% 0)' }}
                  animate={{ opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0)' }}
                  exit={{ opacity: 0, y: -8, clipPath: 'inset(0 0 100% 0)' }}
                  transition={{ duration: 0.25, ease: [0.7, 0, 0.2, 1] }}
                >
                  <span className="hx-dropdown-email">{user.email}</span>
                  <Link to="/suporte" className="hx-report" onClick={() => setDropdownOpen(false)}>
                    <FaHeadset /> Suporte e denúncias
                  </Link>
                  {reportProblemAvailable && (
                    <button onClick={() => { setDropdownOpen(false); openReportProblem(); }} className="hx-report">
                      <FaBug /> Reportar problema
                    </button>
                  )}
                  <button onClick={handleLogout} className="hx-logout">
                    <FaSignOutAlt /> Sair
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        ) : (
          <Link to="/login" className="hx-button">Entrar ou criar conta</Link>
        )}
      </div>
    </header>
  );
};

export default Header;
