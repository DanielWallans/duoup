import React from 'react';
import { FaRedo, FaHome } from 'react-icons/fa';
import Logo from './Logo';
import '../styles/CrashScreen.css';

// Tela mostrada quando um erro quebra a página (no lugar de uma tela em branco)
const CrashScreen = ({ onRetry }) => (
  <main className="crash" role="alert">
    <div className="crash-box hx-panel">
      <Logo size={56} />
      <h1>Algo deu errado por aqui</h1>
      <p>A página encontrou um erro inesperado. Ele já foi registrado para a gente corrigir.</p>
      <div className="crash-actions">
        <button className="hx-button" onClick={() => { onRetry?.(); window.location.reload(); }}>
          <FaRedo /> Recarregar
        </button>
        <a className="hx-button ghost" href="/home"><FaHome /> Voltar ao Feed</a>
      </div>
    </div>
  </main>
);

export default CrashScreen;
