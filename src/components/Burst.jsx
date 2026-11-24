import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import '../styles/Burst.css';

const PARTICLES = 8;

// Explosão de partículas hexagonais + anel, usada ao curtir e reagir.
// Muda o "trigger" (um número que cresce) para disparar de novo.
const Burst = ({ trigger, color = 'var(--ember)', size = 1 }) => (
  <AnimatePresence>
    {trigger > 0 && (
      <span key={trigger} className="burst" aria-hidden="true" style={{ '--burst-color': color }}>
        <motion.i
          className="burst-ring"
          initial={{ scale: 0.3, opacity: 0.9 }}
          animate={{ scale: 2.6 * size, opacity: 0 }}
          transition={{ duration: 0.55, ease: 'easeOut' }}
        />
        {Array.from({ length: PARTICLES }, (_, i) => {
          const angle = (i / PARTICLES) * Math.PI * 2 + (i % 2 ? 0.2 : 0);
          const dist = (i % 2 ? 22 : 30) * size;
          return (
            <motion.i
              key={i}
              className={`burst-dot ${i % 2 ? 'alt' : ''}`}
              initial={{ x: 0, y: 0, scale: 0.4, opacity: 1 }}
              animate={{ x: Math.cos(angle) * dist, y: Math.sin(angle) * dist, scale: [0.4, 1.1, 0], opacity: [1, 1, 0] }}
              transition={{ duration: 0.65, ease: [0.2, 0.8, 0.3, 1] }}
            />
          );
        })}
      </span>
    )}
  </AnimatePresence>
);

export default Burst;
