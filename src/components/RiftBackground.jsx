import React from 'react';
import '../styles/RiftBackground.css';

// Fundo fixo do app: névoa do Rift, um círculo rúnico girando bem devagar e brasas subindo.
const EMBERS = Array.from({ length: 18 }, (_, i) => ({
  left: `${(i * 53) % 100}%`,
  delay: `${(i * 1.7) % 14}s`,
  duration: `${12 + ((i * 7) % 10)}s`,
  size: 2 + (i % 3),
}));

const RuneCircle = () => (
  <svg className="rift-rune" viewBox="0 0 400 400" aria-hidden="true">
    <circle cx="200" cy="200" r="190" />
    <circle cx="200" cy="200" r="172" strokeDasharray="2 10" />
    <circle cx="200" cy="200" r="120" />
    <polygon points="200,40 338,280 62,280" />
    <polygon points="200,360 62,120 338,120" />
    {Array.from({ length: 36 }, (_, i) => (
      <line key={i} x1="200" y1="10" x2="200" y2={i % 3 === 0 ? 30 : 20} transform={`rotate(${i * 10} 200 200)`} />
    ))}
  </svg>
);

const RiftBackground = () => (
  <div className="rift-bg" aria-hidden="true">
    <div className="rift-glow" />
    <RuneCircle />
    <div className="rift-embers">
      {EMBERS.map((e, i) => (
        <span key={i} style={{ left: e.left, animationDelay: e.delay, animationDuration: e.duration, width: e.size, height: e.size }} />
      ))}
    </div>
    <div className="rift-vignette" />
  </div>
);

export default RiftBackground;
