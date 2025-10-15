import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { motion, AnimatePresence } from 'framer-motion';
import { FaSignOutAlt } from 'react-icons/fa';
import '../styles/Header.css';

const Header = ({ user }) => {
  const navigate = useNavigate();
  const [isDropdownOpen, setDropdownOpen] = useState(false);
  const location = useLocation();
  const isProfilePage = location.pathname.startsWith('/profile');

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigate('/login');
    } catch (error) {
      console.error('Erro ao fazer logout:', error);
    }
  };

  return (
    <header className={`hextech-header ${isProfilePage ? 'solid' : ''}`}>
      <div className="corner-decoration top-left"></div>
      <div className="corner-decoration top-right"></div>

      <motion.div
        className="header-logo"
        initial={{ opacity: 0, x: -50 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5, delay: 0.2 }}
      >
        <Link to="/home" className="logo-link">DuoUp</Link>
      </motion.div>

      <motion.nav
        className="header-nav"
        initial={{ opacity: 0, y: -30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.4 }}
      >
        <Link to="/home" className="nav-link"><span>Home</span></Link>
        
        {user && (
          <>
            <Link to={`/profile/${user.uid}`} className="nav-link">
              <span>Meu Perfil</span>
            </Link>
            
            {/* 3. ADICIONAR O NOVO LINK PARA O CLASH */}
            <Link to="/clash" className="nav-link">
              <span>Clash</span>
            </Link>
          </>
        )}
      </motion.nav>

      <motion.div
        className="header-actions"
        initial={{ opacity: 0, x: 50 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5, delay: 0.6 }}
      >
        {user && user.nickname ? (
          <>
            <button className="user-nickname-button" onClick={() => setDropdownOpen(!isDropdownOpen)}>
              {user.nickname}
            </button>
            <AnimatePresence>
              {isDropdownOpen && (
                <motion.div
                  className="user-dropdown"
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                >
                  <div className="dropdown-info">
                    <span className="dropdown-email">{user.email}</span>
                  </div>
                  <button onClick={handleLogout} className="dropdown-logout-button">
                    <FaSignOutAlt /> Sair
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        ) : (
          <div className="visitor-actions">
            <Link to="/login" className="login-button">Entrar / Cadastrar</Link>
          </div>
        )}
      </motion.div>
    </header>
  );
};

export default Header;
