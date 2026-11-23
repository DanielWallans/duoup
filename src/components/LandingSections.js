import React, { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { FaLink, FaUsers, FaHandshake, FaCrosshairs, FaIdCard, FaBeer, FaShieldAlt, FaChevronDown, FaCheck } from 'react-icons/fa';
import '../styles/LandingSections.css';

gsap.registerPlugin(ScrollTrigger);

const STEPS = [
  {
    icon: <FaLink />,
    title: 'Vincule sua conta Riot',
    text: 'Você prova que a conta é sua trocando o ícone de invocador por alguns segundos. Não pedimos sua senha da Riot. A partir daí, elo, maestrias e partidas vêm direto da API oficial.',
  },
  {
    icon: <FaUsers />,
    title: 'Entre na fila',
    text: 'Escolha Solo/Duo, Flex, Normal ou ARAM, diga a rota que você joga e a que procura, e conte o clima: subindo de elo, querendo só se divertir ou tentando sair do tilt.',
  },
  {
    icon: <FaHandshake />,
    title: 'Aceite e jogue',
    text: 'Quando aparece alguém compatível, toca um aviso e vocês têm 20 segundos para aceitar. Depois da partida, cada um avalia o outro, e isso vira reputação no perfil.',
  },
];

const FEATURES = [
  {
    icon: <FaCrosshairs />,
    title: 'Fila que entende o jogo',
    text: 'Junta quem está no mesmo elo ou um acima, com rotas que se completam e na mesma fase. Quem é bem avaliado depois dos duos sai na frente.',
  },
  {
    icon: <FaIdCard />,
    title: 'Perfil com dados reais',
    text: 'Elo, nível, maestrias, sequência atual e as últimas partidas, tudo puxado da Riot. O fundo do perfil pode ser qualquer skin do jogo.',
  },
  {
    icon: <FaBeer />,
    title: 'Taverna',
    text: 'Feed para postar prints, aquela jogada absurda ou chamar a galera. Tem curtidas, comentários e um chat geral em tempo real.',
  },
  {
    icon: <FaShieldAlt />,
    title: 'Comunidade limpa',
    text: 'Avaliações depois de cada duo, denúncia de posts e comentários e bloqueio de jogadores. Quem você bloqueia nunca cai com você na fila.',
  },
];

const FAQ = [
  ['O DuoUp é gratuito?', 'Sim. Basta criar uma conta com email e senha.'],
  ['Preciso vincular minha conta Riot?', 'Para entrar na fila, sim: é assim que garantimos que o elo e as partidas de todo mundo são reais. Para ler a Taverna, não.'],
  ['Vocês pedem a senha da minha conta do LoL?', 'Nunca. A verificação é só trocar o ícone de invocador, e os dados vêm da API pública da Riot.'],
  ['Funciona em qual servidor?', 'Por enquanto só no servidor brasileiro (BR1).'],
  ['O DuoUp é da Riot Games?', 'Não. É um projeto independente, que usa a API oficial da Riot dentro das regras dela.'],
];

const Faq = () => {
  const [open, setOpen] = useState(0);
  return (
    <dl className="ls-faq">
      {FAQ.map(([q, a], i) => (
        <div key={q} className={`ls-faq-item ${open === i ? 'open' : ''}`}>
          <dt>
            <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
              {q} <FaChevronDown aria-hidden="true" />
            </button>
          </dt>
          <dd><p>{a}</p></dd>
        </div>
      ))}
    </dl>
  );
};

// Exemplo ilustrativo de um par formado pela fila
const DuoDemo = () => (
  <div className="ls-demo" aria-label="Exemplo de duo formado pela fila">
    <div className="ls-demo-player">
      <span className="ls-demo-role">Selva</span>
      <strong>Ouro II</strong>
      <span className="ls-demo-form"><i className="W">V</i><i className="W">V</i><i className="W">V</i><i className="L">D</i></span>
    </div>
    <div className="ls-demo-link">
      <span className="ls-demo-score">94%</span>
      <small>compatíveis</small>
    </div>
    <div className="ls-demo-player">
      <span className="ls-demo-role">Meio</span>
      <strong>Ouro I</strong>
      <span className="ls-demo-form"><i className="W">V</i><i className="W">V</i><i className="L">D</i><i className="W">V</i></span>
    </div>
    <ul className="ls-demo-why">
      <li><FaCheck /> Elo a uma divisão de distância</li>
      <li><FaCheck /> Selva e Meio se completam</li>
      <li><FaCheck /> Os dois em sequência de vitórias</li>
      <li><FaCheck /> 92% recomendariam jogar de novo</li>
    </ul>
  </div>
);

const LandingSections = () => {
  const rootRef = useRef(null);

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.utils.toArray('.ls-reveal').forEach((el) => {
        gsap.from(el, {
          y: 50,
          opacity: 0,
          duration: 1,
          ease: 'expo.out',
          scrollTrigger: { trigger: el, start: 'top 85%', once: true },
        });
      });
      gsap.from('.ls-step', {
        y: 60,
        opacity: 0,
        duration: 1,
        stagger: 0.15,
        ease: 'expo.out',
        scrollTrigger: { trigger: '.ls-steps', start: 'top 80%', once: true },
      });
      gsap.from('.ls-feature', {
        y: 40,
        opacity: 0,
        duration: 0.9,
        stagger: 0.1,
        ease: 'expo.out',
        scrollTrigger: { trigger: '.ls-features', start: 'top 80%', once: true },
      });
      gsap.from('.ls-steps-line', {
        scaleX: 0,
        duration: 1.6,
        ease: 'power3.inOut',
        scrollTrigger: { trigger: '.ls-steps', start: 'top 75%', once: true },
      });
    }, rootRef);
    // a página entra com animação de portões: recalcula as posições depois
    const t = setTimeout(() => ScrollTrigger.refresh(), 1200);
    return () => { clearTimeout(t); ctx.revert(); };
  }, []);

  const toTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => document.querySelector('.landing-form input')?.focus({ preventScroll: true }), 700);
  };

  return (
    <div className="ls" ref={rootRef}>
      <section className="ls-section" id="como-funciona" aria-labelledby="ls-how">
        <p className="ls-kicker ls-reveal">Como funciona</p>
        <h2 id="ls-how" className="ls-title ls-reveal">Do lobby ao duo em três passos</h2>
        <ol className="ls-steps">
          <span className="ls-steps-line" aria-hidden="true" />
          {STEPS.map((s, i) => (
            <li key={s.title} className="ls-step">
              <span className="ls-step-num">{String(i + 1).padStart(2, '0')}</span>
              <span className="ls-step-icon">{s.icon}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="ls-section ls-split" aria-labelledby="ls-match">
        <div>
          <p className="ls-kicker ls-reveal">A fila</p>
          <h2 id="ls-match" className="ls-title ls-reveal">Não é sorteio. É alguém que joga como você.</h2>
          <p className="ls-lede ls-reveal">
            Pedir duo em grupo é loteria: aparece gente de outro elo, da mesma rota ou num dia completamente
            diferente do seu. O DuoUp olha para o que importa antes de juntar dois jogadores, e só forma o par
            quando faz sentido para os dois.
          </p>
        </div>
        <div className="ls-reveal"><DuoDemo /></div>
      </section>

      <section className="ls-section" aria-labelledby="ls-features">
        <p className="ls-kicker ls-reveal">O que tem dentro</p>
        <h2 id="ls-features" className="ls-title ls-reveal">Feito para quem joga de verdade</h2>
        <div className="ls-features">
          {FEATURES.map((f) => (
            <article key={f.title} className="ls-feature">
              <span className="ls-feature-icon">{f.icon}</span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="ls-section ls-narrow" aria-labelledby="ls-faq">
        <p className="ls-kicker ls-reveal">Dúvidas</p>
        <h2 id="ls-faq" className="ls-title ls-reveal">Perguntas frequentes</h2>
        <div className="ls-reveal"><Faq /></div>
      </section>

      <section className="ls-cta ls-reveal" aria-labelledby="ls-cta">
        <h2 id="ls-cta">Seu próximo duo já está na fila.</h2>
        <p>Crie a conta, vincule a Riot e entre na fila. Leva menos de dois minutos.</p>
        <button type="button" className="hx-button" onClick={toTop}>Começar agora</button>
      </section>

      <footer className="landing-legal ls-legal">
        DuoUp não é endossado pela Riot Games e não reflete as opiniões da Riot Games ou de qualquer pessoa
        oficialmente envolvida na produção ou gerenciamento de League of Legends.
        <span className="legal-links">
          <Link to="/privacidade">Política de Privacidade</Link>
          <Link to="/termos">Termos de Uso</Link>
        </span>
      </footer>
    </div>
  );
};

export default LandingSections;
