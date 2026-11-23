import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { initSentry, ErrorBoundary } from './sentry';
import CrashScreen from './components/CrashScreen';
import App from './App';

initSentry();

const container = document.getElementById('root');
const root = createRoot(container);
root.render(
  <React.StrictMode>
    {/* se algo quebrar a tela, mostra um aviso no lugar da página em branco (e o Sentry registra) */}
    <ErrorBoundary fallback={({ resetError }) => <CrashScreen onRetry={resetError} />}>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
