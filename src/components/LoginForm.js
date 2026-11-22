import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '../supabase';
import '../styles/LoginForm.css';

const LoginForm = () => {
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmSenha, setConfirmSenha] = useState('');
  const [modoRegistro, setModoRegistro] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mensagem, setMensagem] = useState(null);
  const [esqueci, setEsqueci] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMensagem(null);
    if (esqueci) {
      setLoading(true);
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/nova-senha` });
        if (error) throw error;
        setMensagem({ tipo: 'sucesso', texto: 'Se esse email tiver conta, enviamos um link para criar uma senha nova. Confira também o spam.' });
      } catch (err) {
        const msg = (err?.message || '').toLowerCase();
        setMensagem({ tipo: 'erro', texto: msg.includes('rate') ? 'Muitas tentativas. Espere um minuto e tente de novo.' : 'Não foi possível enviar o email agora. Tente de novo.' });
      } finally {
        setLoading(false);
      }
      return;
    }
    if (modoRegistro && nickname.trim().length < 2) {
      setMensagem({ tipo: 'erro', texto: 'Escolha um nickname com pelo menos 2 caracteres.' });
      return;
    }
    if (modoRegistro && senha !== confirmSenha) {
      setMensagem({ tipo: 'erro', texto: 'As senhas não coincidem.' });
      return;
    }
    setLoading(true);
    try {
      if (modoRegistro) {
        // O perfil é criado automaticamente no banco (trigger handle_new_user)
        const { data, error } = await supabase.auth.signUp({
          email,
          password: senha,
          options: { data: { nickname: nickname.trim() } },
        });
        if (error) throw error;
        if (data.session) {
          navigate('/home');
          return;
        }
        setMensagem({ tipo: 'sucesso', texto: 'Conta criada! Confirme o seu email e depois faça o login.' });
        setModoRegistro(false);
        setConfirmSenha('');
        setNickname('');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
        if (error) throw error;
        navigate('/home');
      }
    } catch (err) {
      const msg = (err?.message || '').toLowerCase();
      console.error('Erro de autenticação:', err);
      let friendlyMessage = `Ocorreu um erro: ${err?.message || 'tente novamente.'}`;
      if (msg.includes('already registered')) friendlyMessage = 'Este email já está em uso.';
      else if (msg.includes('invalid login credentials')) friendlyMessage = 'Email ou senha inválidos.';
      else if (msg.includes('email not confirmed')) friendlyMessage = 'Confirme o seu email antes de entrar.';
      else if (msg.includes('password')) friendlyMessage = 'A senha precisa ter pelo menos 6 caracteres.';
      setMensagem({ tipo: 'erro', texto: friendlyMessage });
    } finally {
      setLoading(false);
    }
  };

  const trocarModo = (registro) => {
    setModoRegistro(registro);
    setEsqueci(false);
    setMensagem(null);
  };

  const campo = (id, label, props, animated = false) => (
    <motion.label
      key={id}
      className="lf-field"
      layout
      initial={animated ? { opacity: 0, height: 0 } : false}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.3, ease: [0.7, 0, 0.2, 1] }}
    >
      <span className="lf-label">{label}</span>
      <input id={id} className="lf-input" required {...props} />
    </motion.label>
  );

  return (
    <div className="login-form">
      <div className="lf-tabs" role="tablist" aria-label="Entrar ou criar conta">
        {[['entrar', 'Entrar', false], ['criar', 'Criar conta', true]].map(([key, text, registro]) => (
          <button key={key} type="button" role="tab" aria-selected={modoRegistro === registro} className={`lf-tab ${modoRegistro === registro ? 'active' : ''}`} onClick={() => trocarModo(registro)}>
            {text}
            {modoRegistro === registro && <motion.span layoutId="lf-tab-mark" className="lf-tab-mark" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
          </button>
        ))}
      </div>

      <p className="lf-hint">{esqueci ? 'Informe o email da conta e enviaremos um link para criar uma senha nova.' : modoRegistro ?'Leva menos de um minuto. Depois é só entrar na fila.' : 'Bem-vindo de volta, invocador.'}</p>

      <AnimatePresence>
        {mensagem && (
          <motion.div className={`lf-message ${mensagem.tipo}`} role="alert" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            {mensagem.texto}
          </motion.div>
        )}
      </AnimatePresence>

      <form onSubmit={handleSubmit} className="lf-form">
        <AnimatePresence initial={false}>
          {modoRegistro && campo('nickname', 'Nickname', { type: 'text', placeholder: 'Como te chamam no Rift', maxLength: 24, value: nickname, onChange: (e) => setNickname(e.target.value) }, true)}
        </AnimatePresence>
        {campo('email', 'Email', { type: 'email', autoComplete: 'email', placeholder: 'voce@email.com', value: email, onChange: (e) => setEmail(e.target.value) })}
        <AnimatePresence initial={false}>
          {!esqueci && campo('senha', 'Senha', { type: 'password', autoComplete: modoRegistro ? 'new-password' : 'current-password', placeholder: 'Mínimo de 6 caracteres', value: senha, onChange: (e) => setSenha(e.target.value) }, true)}
        </AnimatePresence>
        <AnimatePresence initial={false}>
          {modoRegistro && campo('confirmSenha', 'Confirme a senha', { type: 'password', autoComplete: 'new-password', placeholder: 'Repita a senha', value: confirmSenha, onChange: (e) => setConfirmSenha(e.target.value) }, true)}
        </AnimatePresence>

        <motion.button type="submit" className="hx-button lf-submit" disabled={loading} layout>
          {loading ? 'Conectando...' : esqueci ? 'Enviar link' : (modoRegistro ? 'Criar conta' : 'Entrar')}
        </motion.button>
        {!modoRegistro && (
          <button type="button" className="lf-forgot" onClick={() => { setEsqueci(!esqueci); setMensagem(null); }}>
            {esqueci ? 'Voltar para o login' : 'Esqueci minha senha'}
          </button>
        )}
        {modoRegistro && (
          <p className="lf-consent">
            Ao criar a conta, você concorda com os <Link to="/termos">Termos de Uso</Link> e a <Link to="/privacidade">Política de Privacidade</Link>.
          </p>
        )}
      </form>
    </div>
  );
};

export default LoginForm;
