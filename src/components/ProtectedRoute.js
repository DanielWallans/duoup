import React from 'react';
import { Navigate } from 'react-router-dom';

// ProtectedRoute: recebe `user` (objeto ou null) e `children`.
// Se `user` existir, renderiza `children`. Senão, redireciona para '/'.
const ProtectedRoute = ({ user, children }) => {
  if (!user) {
    return <Navigate to="/" replace />;
  }
  return children;
};

export default ProtectedRoute;
