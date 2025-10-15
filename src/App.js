import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from './firebase';
import { doc, getDoc } from 'firebase/firestore';

// Páginas e Componentes
import LandingPage from './pages/LandingPage';
import HomePage from './pages/HomePage';
import ProfilePage from './pages/ProfilePage';
import CreateProfile from './pages/CreateProfile';
import SocialBar from './components/SocialBar';
import ClashPage from './pages/ClashPage'; // 1. IMPORTAR A NOVA PÁGINA

// Notificações
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './styles/Notifications.css';

const ProtectedRoute = ({ user, children }) => {
  const location = useLocation();
  if (!user) { return <Navigate to="/login" replace />; }
  if (!user.nickname && location.pathname !== '/create-profile') { return <Navigate to="/create-profile" replace />; }
  if (user.nickname && location.pathname === '/create-profile') { return <Navigate to="/home" replace />; }
  return children;
};

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const docRef = doc(db, 'users', firebaseUser.uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists() && docSnap.data().nickname) {
          setUser({ uid: firebaseUser.uid, ...docSnap.data() });
        } else {
          setUser({ uid: firebaseUser.uid, email: firebaseUser.email });
        }
      } else {
        setUser(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  if (loading) {
    return <div className="loading-screen">A carregar DuoUp...</div>;
  }

  return (
    <Router>
      <div className="app-container">
        <ToastContainer
          position="bottom-right"
          autoClose={4000}
          hideProgressBar={false}
          newestOnTop={false}
          closeOnClick
          rtl={false}
          pauseOnFocusLoss
          draggable
          pauseOnHover
          theme="dark"
        />
        <Routes>
          <Route path="/login" element={!user ? <LandingPage /> : <Navigate to="/home" />} />
          <Route path="/home" element={<HomePage user={user} />} />
          <Route path="/create-profile" element={user && !user.nickname ? <CreateProfile /> : <Navigate to="/home" />} />
          <Route 
            path="/profile/:userId" 
            element={<ProtectedRoute user={user}><ProfilePage user={user} /></ProtectedRoute>} 
          />
          
          {/* 2. ADICIONAR A NOVA ROTA PARA O CLASH */}
          <Route 
            path="/clash" 
            element={<ProtectedRoute user={user}><ClashPage user={user} /></ProtectedRoute>} 
          />
          
          <Route path="/" element={<Navigate to="/home" />} />
        </Routes>
        
        {user && <SocialBar user={user} />}
      </div>
    </Router>
  );
}

export default App;

