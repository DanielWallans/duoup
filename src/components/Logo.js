import React from 'react';
import '../styles/Logo.css';

// Logo DuoUp: um brasão hexagonal com duas divisas subindo lado a lado.
// A dourada e a arcana são os dois jogadores do duo; juntas formam uma seta de "subir de elo".
export const LogoMark = ({ size = 40, className = '' }) => (
  <svg className={`logo-mark ${className}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <defs>
      <linearGradient id="lm-gold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff3d1" />
        <stop offset="0.55" stopColor="#d4af6a" />
        <stop offset="1" stopColor="#8a6a30" />
      </linearGradient>
      <linearGradient id="lm-arcane" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#d9fbff" />
        <stop offset="1" stopColor="#2aa7b5" />
      </linearGradient>
    </defs>
    {/* brasão */}
    <path className="lm-crest" d="M32 2 58 17v30L32 62 6 47V17Z" fill="#0b1424" stroke="url(#lm-gold)" strokeWidth="3" strokeLinejoin="round" />
    <path d="M32 9 52 20.5v23L32 55 12 43.5v-23Z" fill="none" stroke="#6b5428" strokeWidth="1" />
    {/* divisa de baixo: jogador arcano */}
    <path className="lm-chev lm-chev-low" d="M18 42 32 30l14 12-4.5 4L32 38l-9.5 8Z" fill="url(#lm-arcane)" />
    {/* divisa de cima: jogador dourado */}
    <path className="lm-chev lm-chev-high" d="M18 30 32 18l14 12-4.5 4L32 26l-9.5 8Z" fill="url(#lm-gold)" />
    {/* faísca no topo */}
    <circle cx="32" cy="12.5" r="2" fill="#fff3d1" />
  </svg>
);

const Logo = ({ size = 40, className = '' }) => (
  <span className={`logo ${className}`}>
    <LogoMark size={size} />
    <span className="logo-word">
      Duo<span className="logo-word-up">Up</span>
    </span>
  </span>
);

export default Logo;
