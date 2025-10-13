import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import AOS from 'aos';
import 'aos/dist/aos.css';
import LoginForm from '../components/LoginForm';
import '../styles/LandingPage.css';

const LandingPage = () => {
  useEffect(() => {
    AOS.init({
      duration: 1000,
      once: true,
      easing: 'ease-out'
    });
  }, []);

  const variacoesTitulo = {
    escondido: {
      opacity: 0,
      y: -50
    },
    visivel: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.8,
        ease: 'easeOut'
      }
    }
  };

  const variacoesContainer = {
    escondido: {
      opacity: 0,
      scale: 0.9
    },
    visivel: {
      opacity: 1,
      scale: 1,
      transition: {
        duration: 0.6,
        delay: 0.3,
        ease: 'easeOut'
      }
    }
  };

  return (
    <div className="pagina-inicial">
      <div className="overlay-escuro" />

      <div className="conteudo-principal">
        <motion.div
          className="secao-titulo"
          variants={variacoesTitulo}
          initial="escondido"
          animate="visivel"
        >
          <h1 className="titulo-principal" data-aos="fade-down">
            Bem-vindo ao <span className="destaque-hextech">DuoUp</span>
          </h1>
          <p className="subtitulo" data-aos="fade-up" data-aos-delay="200">
            A rede social definitiva para invocadores. Conecte-se com jogadores,
            compartilhe suas conquistas épicas e domine o Rift juntos.
          </p>
        </motion.div>

        <motion.div
          className="container-formulario"
          variants={variacoesContainer}
          initial="escondido"
          animate="visivel"
          data-aos="zoom-in"
          data-aos-delay="400"
        >
          <LoginForm />
        </motion.div>

        <div className="rodape-pagina" data-aos="fade-up" data-aos-delay="600">
          <p className="texto-rodape">
            DuoUp não é endossado pela Riot Games e não reflete as opiniões ou
            visões da Riot Games ou de qualquer pessoa oficialmente envolvida na
            produção ou gerenciamento de League of Legends.
          </p>
        </div>
      </div>
    </div>
  );
};

export default LandingPage;

