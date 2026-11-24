import React, { useState, useEffect, useCallback } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { supabase } from './supabase';
import { getProfile, isAdmin } from './api';
import { setSentryUser } from './sentry';

// Páginas e Componentes
import LandingPage from './pages/LandingPage';
import HomePage from './pages/HomePage';
import ProfilePage from './pages/ProfilePage';
import QueuePage from './pages/QueuePage';
import LegalPage from './pages/LegalPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import ModerationPage from './pages/ModerationPage';
import SupportPage from './pages/SupportPage';
import CreateProfile from './pages/CreateProfile';
import SocialBar from './components/SocialBar';
import DuoReviewPrompt from './components/DuoReviewPrompt';
import RiftBackground from './components/RiftBackground';
import PageGates from './components/PageGates';
import { DialogHost } from './components/Dialog';
import { ReportProblemHost } from './components/ReportProblem';
import { BanDialogHost } from './components/BanDialog';
import BanBanner from './components/BanBanner';
import { AnimatePresence } from 'framer-motion';

// Notificações
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './styles/Notifications.css';

const ProtectedRoute = ({ user, children }) => {
  const location = useLocation();
  if (!user) { return <Navigate to="/login" replace />; }
  if (!user.nickname && location.pathname !== '/create-profile') { return <Navigate to="/create-profile" replace />; }
  return children;
};

const gated = (el) => <PageGates>{el}</PageGates>;

// As rotas ficam dentro do AnimatePresence para a página antiga "sair" antes da nova entrar
const AnimatedRoutes = ({ user, refreshUser }) => {
  const location = useLocation();
  // Trocar de um perfil para outro não precisa fechar os portões
  const pageKey = location.pathname.split('/')[1] || 'home';
  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={pageKey}>
        <Route path="/login" element={!user ? gated(<LandingPage />) : <Navigate to="/home" />} />
        <Route path="/home" element={user ? gated(<HomePage user={user} />) : <Navigate to="/login" replace />} />
        <Route
          path="/create-profile"
          element={user && !user.nickname ? gated(<CreateProfile user={user} onSaved={refreshUser} />) : <Navigate to="/home" />}
        />
        <Route
          path="/profile/:userId"
          element={<ProtectedRoute user={user}>{gated(<ProfilePage user={user} onProfileChange={refreshUser} />)}</ProtectedRoute>}
        />
        <Route path="/fila" element={<ProtectedRoute user={user}>{gated(<QueuePage user={user} />)}</ProtectedRoute>} />
        <Route
          path="/moderacao"
          element={<ProtectedRoute user={user}>{user?.isAdmin ? gated(<ModerationPage user={user} />) : <Navigate to="/home" replace />}</ProtectedRoute>}
        />
        <Route path="/suporte" element={<ProtectedRoute user={user}>{gated(<SupportPage user={user} />)}</ProtectedRoute>} />
        <Route path="/suporte/:ticketId" element={<ProtectedRoute user={user}>{gated(<SupportPage user={user} />)}</ProtectedRoute>} />
        <Route path="/nova-senha" element={gated(<ResetPasswordPage user={user} />)} />
        <Route path="/privacidade" element={gated(<LegalPage user={user} doc="privacidade" />)} />
        <Route path="/termos" element={gated(<LegalPage user={user} doc="termos" />)} />
        <Route path="/" element={<Navigate to="/home" />} />
        <Route path="*" element={<Navigate to="/home" />} />
      </Routes>
    </AnimatePresence>
  );
};

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadUser = useCallback(async (session) => {
    setSentryUser(session?.user?.id || null);
    if (!session?.user) {
      setUser(null);
      return;
    }
    try {
      const [profile, admin] = await Promise.all([getProfile(session.user.id), isAdmin()]);
      setUser({ ...(profile || {}), uid: session.user.id, email: session.user.email, isAdmin: admin });
      setSentryUser(session.user.id, profile?.nickname);
    } catch (err) {
      console.error('Erro ao carregar perfil:', err);
      setUser({ uid: session.user.id, email: session.user.email });
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => loadUser(data.session).finally(() => setLoading(false)));

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      // Link de recuperação de senha: garante que a pessoa caia na tela de senha nova
      if (event === 'PASSWORD_RECOVERY' && window.location.pathname !== '/nova-senha') {
        window.location.replace('/nova-senha');
        return;
      }
      // Evita chamar o Supabase de dentro do callback (recomendação da lib)
      setTimeout(() => loadUser(session), 0);
    });
    return () => subscription.unsubscribe();
  }, [loadUser]);

  // Permite que páginas avisem que o perfil mudou (ex.: após editar)
  const refreshUser = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    await loadUser(data.session);
  }, [loadUser]);

  if (loading) {
    return <div className="loading-screen">Carregando DuoUp...</div>;
  }

  return (
    <Router>
      <div className="app-container">
        <ToastContainer position="bottom-right" autoClose={4000} newestOnTop={false} closeOnClick pauseOnFocusLoss draggable pauseOnHover theme="dark" />
        <DialogHost />
        <ReportProblemHost />
        <BanDialogHost />
        {user && user.nickname && <BanBanner user={user} />}
        <RiftBackground />
        <AnimatedRoutes user={user} refreshUser={refreshUser} />

        {user && user.nickname && <SocialBar user={user} />}
        {user && user.nickname && <DuoReviewPrompt user={user} />}
      </div>
    </Router>
  );
}

export default App;
