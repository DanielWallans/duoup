import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { auth, db } from '../firebase';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc } from "firebase/firestore";
import '../styles/LoginForm.css';

const LoginForm = () => {
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmSenha, setConfirmSenha] = useState('');
  const [modoRegistro, setModoRegistro] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mensagem, setMensagem] = useState(null);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMensagem(null);
    if (modoRegistro && !nickname.trim()) {
        setMensagem({ tipo: 'erro', texto: 'Por favor, preencha um nickname.' });
        return;
    }
    if (modoRegistro && senha !== confirmSenha) {
        setMensagem({ tipo: 'erro', texto: 'As senhas não coincidem.' });
        return;
    }
    setLoading(true);
    try {
      if (modoRegistro) {
        const userCredential = await createUserWithEmailAndPassword(auth, email, senha);
        const newUser = userCredential.user;
        await setDoc(doc(db, "users", newUser.uid), {
          nickname: nickname,
          email: newUser.email,
          bio: "",
          eloSoloQ: "",
          eloFlex: "",
          roles: { primary: null, secondary: null }, // ESTRUTURA ATUALIZADA
          topChampions: [],
          feedback: { gentil: 0, bomCompanheiro: 0, estrategico: 0, toxico: 0, afk: 0 }
        });
        setMensagem({ tipo: 'sucesso', texto: 'Conta criada! Agora você pode fazer o login.' });
        setModoRegistro(false);
        setConfirmSenha('');
        setNickname('');
      } else {
        await signInWithEmailAndPassword(auth, email, senha);
        navigate('/home');
      }
    } catch (err) {
      let friendlyMessage = 'Ocorreu um erro. Tente novamente.';
      if (err.code === 'auth/email-already-in-use') friendlyMessage = 'Este email já está em uso.';
      if (err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') friendlyMessage = 'Email ou senha inválidos.';
      setMensagem({ tipo: 'erro', texto: friendlyMessage });
    } finally {
      setLoading(false);
    }
  };

  const variacoesBotao = {
    hover: { scale: 1.05, transition: { duration: 0.2 } },
    tap: { scale: 0.95 }
  };

  return (
    <div className="formulario-login">
      <div className="cabecalho-formulario">
        <h2 className="titulo-formulario">{modoRegistro ? 'Criar Conta' : 'Entrar na Rift'}</h2>
        <div className="barra-hextech"></div>
      </div>
      {mensagem && (<div className={`mensagem ${mensagem.tipo}`} role="alert">{mensagem.texto}</div>)}
      <form onSubmit={handleSubmit} className="form">
        {modoRegistro && (
          <div className="grupo-input">
            <label htmlFor="nickname" className="label-input">Nickname</label>
            <input type="text" id="nickname" className="campo-input" placeholder="Seu nome de invocador" value={nickname} onChange={(e) => setNickname(e.target.value)} required />
          </div>
        )}
        <div className="grupo-input">
          <label htmlFor="email" className="label-input">Email</label>
          <input type="email" id="email" className="campo-input" placeholder="seu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="grupo-input">
          <label htmlFor="senha" className="label-input">Senha</label>
          <input type="password" id="senha" className="campo-input" placeholder="••••••••" value={senha} onChange={(e) => setSenha(e.target.value)} required />
        </div>
        {modoRegistro && (
          <div className="grupo-input">
            <label htmlFor="confirmSenha" className="label-input">Confirme a senha</label>
            <input type="password" id="confirmSenha" className="campo-input" placeholder="••••••••" value={confirmSenha} onChange={(e) => setConfirmSenha(e.target.value)} required />
          </div>
        )}
        <motion.button type="submit" className="botao-primario" disabled={loading} variants={variacoesBotao} whileHover="hover" whileTap="tap">
          {loading ? 'Carregando...' : (modoRegistro ? 'Criar Conta' : 'Entrar')}
        </motion.button>
        <div className="toggle-modo">
          <p className="texto-toggle">{modoRegistro ? 'Já tem uma conta?' : 'Ainda não tem conta?'}</p>
          <motion.button type="button" className="botao-secundario" onClick={() => setModoRegistro(!modoRegistro)} variants={variacoesBotao} whileHover="hover" whileTap="tap">
            {modoRegistro ? 'Fazer Login' : 'Cadastre-se'}
          </motion.button>
        </div>
      </form>
    </div>
  );
};

export default LoginForm;