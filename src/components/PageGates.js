import React from 'react';
import { motion } from 'framer-motion';
import '../styles/PageGates.css';

// Transição entre páginas: dois portões de forja se fecham sobre a página antiga
// e se abrem revelando a nova, com um selo hextech na emenda.
const EASE = [0.7, 0, 0.2, 1];

const gate = (side) => ({
  initial: { x: '0%' },
  animate: { x: side === 'left' ? '-101%' : '101%', transition: { duration: 0.7, ease: EASE, delay: 0.15 } },
  exit: { x: '0%', transition: { duration: 0.45, ease: EASE } },
});

const seal = {
  initial: { scale: 1, opacity: 1, rotate: 0 },
  animate: { scale: 0.4, opacity: 0, rotate: 90, transition: { duration: 0.35, ease: EASE } },
  exit: { scale: 1, opacity: 1, rotate: 0, transition: { duration: 0.3, delay: 0.2, ease: EASE } },
};

const PageGates = ({ children }) => {
  return (
    <motion.div className="page-gates-scope" initial="initial" animate="animate" exit="exit">
      {children}
      <motion.div className="gate gate-left" variants={gate('left')} aria-hidden="true" />
      <motion.div className="gate gate-right" variants={gate('right')} aria-hidden="true" />
      <motion.svg className="gate-seal" viewBox="0 0 100 100" variants={seal} aria-hidden="true">
        <polygon points="50,4 92,27 92,73 50,96 8,73 8,27" />
        <polygon points="50,22 76,37 76,63 50,78 24,63 24,37" />
        <circle cx="50" cy="50" r="7" />
      </motion.svg>
    </motion.div>
  );
};

export default PageGates;
