import React from 'react';
import { FaRedo, FaHome, FaBug } from 'react-icons/fa';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Logo from './Logo';
import { ReportProblemHost, openReportProblem, reportProblemAvailable } from './ReportProblem';
import '../styles/CrashScreen.css';

// Tela mostrada quando um erro quebra a página (no lugar de uma tela em branco).
// Fica fora do App, então monta o próprio formulário de "Reportar problema" e os avisos.
const CrashScreen = ({ onRetry }) => (
  <main className="crash" role="alert">
    <ToastContainer position="bottom-right" autoClose={4000} theme="dark" />
    <ReportProblemHost />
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
      {reportProblemAvailable && (
        <button className="crash-report" onClick={openReportProblem}>
          <FaBug /> Contar o que você estava fazendo
        </button>
      )}
    </div>
  </main>
);

export default CrashScreen;
