import React, { useEffect, useLayoutEffect, useRef, useState, lazy, Suspense } from 'react';
import gsap from 'gsap';
import { FaChevronDown } from 'react-icons/fa';
import LoginForm from '../components/LoginForm';
import LandingSections from '../components/LandingSections';
import Logo from '../components/Logo';
import '../styles/LandingPage.css';
import '../styles/LegalPage.css';

// A cena 3D é carregada à parte para não atrasar o primeiro desenho da página
const NexusScene = lazy(() => import('../components/NexusScene'));

const HEADLINE = 'Seu próximo duo já está na fila.';

const FACTS = [
  'Mesmo elo, ou um acima',
  'Rotas que se completam',
  'A mesma fase: subindo ou saindo do tilt',
];

const formatTimer = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Selo que acompanha a cena 3D: cronômetro da fila e, no encontro, "Duo encontrado"
const QueueStatus = ({ phase }) => {
  const timerRef = useRef(null);
  const rootRef = useRef(null);

  useEffect(() => {
    const el = timerRef.current;
    if (!el) return undefined;
    if (phase === 'searching') {
      const counter = { s: 0 };
      const tween = gsap.to(counter, {
        s: 59,
        duration: 59,
        ease: 'none',
        onUpdate: () => { el.textContent = formatTimer(counter.s * 0.25); },
      });
      return () => tween.kill();
    }
    if (phase === 'found') {
      gsap.fromTo(rootRef.current, { scale: 1.15, filter: 'brightness(2)' }, { scale: 1, filter: 'brightness(1)', duration: 0.6, ease: 'power3.out' });
    }
    return undefined;
  }, [phase]);

  return (
    <div ref={rootRef} className={`queue-status ${phase === 'found' ? 'is-found' : ''}`} role="status" aria-live="polite">
      <span className="queue-status-dot" />
      {phase === 'found' ? (
        <span>Duo encontrado</span>
      ) : (
        <span>Procurando duo <span ref={timerRef} className="queue-status-timer">0:00</span></span>
      )}
    </div>
  );
};

const LandingPage = () => {
  const rootRef = useRef(null);
  const [phase, setPhase] = useState('searching');

  useLayoutEffect(() => {
    const reduce = false; // a cena é a identidade do login: sempre animada
    const ctx = gsap.context(() => {
      if (reduce) return;
      const tl = gsap.timeline({ defaults: { ease: 'expo.out' }, delay: 0.75 });
      tl.from('.landing-top', { y: -30, opacity: 0, duration: 1 })
        .from('.hl-word', { yPercent: 110, rotateX: -80, opacity: 0, duration: 1.2, stagger: 0.07, transformOrigin: '50% 100% -40px' }, '-=0.6')
        .from('.landing-lede', { y: 20, opacity: 0, duration: 1 }, '-=0.8')
        .from('.lf-tabs, .lf-hint, .lf-field, .lf-submit', { y: 24, opacity: 0, duration: 0.9, stagger: 0.08 }, '-=0.7')
        .from('.queue-status', { y: 20, opacity: 0, duration: 0.8 }, '-=0.9')
        .from('.landing-facts li', { y: 14, opacity: 0, duration: 0.7, stagger: 0.12 }, '-=0.5')
        .from('.landing-scroll-cue', { y: -10, opacity: 0, duration: 0.8 }, '-=0.3')
        .from('.nexus-scene', { opacity: 0, scale: 1.08, duration: 2.2, ease: 'power2.out' }, 0);
    }, rootRef);
    return () => ctx.revert();
  }, []);

  return (
    <div className="landing-page">
    <div className="landing" ref={rootRef}>
      <Suspense fallback={null}>
        <NexusScene onPhase={setPhase} />
      </Suspense>
      <div className="landing-scrim" aria-hidden="true" />

      <header className="landing-top">
        <Logo size={42} />
      </header>

      <main className="landing-grid">
        <section className="landing-pitch">
          <h1 className="landing-title" aria-label={HEADLINE}>
            {HEADLINE.split(' ').map((w, i) => (
              <span className="hl-mask" key={i} aria-hidden="true">
                <span className="hl-word">{w}</span>
              </span>
            ))}
          </h1>
          <p className="landing-lede">
            Chega de mandar mensagem em grupo e esperar alguém te chamar. Entre na fila e o DuoUp encontra um
            jogador do seu elo, na rota que falta e no mesmo momento que você.
          </p>
          <section className="landing-form" aria-label="Entrar no DuoUp">
            <LoginForm />
          </section>
        </section>

        <div className="landing-stage">
          <QueueStatus phase={phase} />
          <ul className="landing-facts">
            {FACTS.map((f) => (<li key={f}>{f}</li>))}
          </ul>
        </div>
      </main>

      <a
        href="#como-funciona"
        className="landing-scroll-cue"
        onClick={(e) => { e.preventDefault(); document.getElementById('como-funciona')?.scrollIntoView({ behavior: 'smooth' }); }}
      >
        Conheça o DuoUp <FaChevronDown aria-hidden="true" />
      </a>
    </div>
    <LandingSections />
    </div>
  );
};

export default LandingPage;
