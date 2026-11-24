import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { supabase } from '../supabase';
import Logo from '../components/Logo';
import '../styles/LoginForm.css';

// Aberta pelo link do email de recuperação: o Supabase já criou a sessão, falta só a senha nova
const ResetPasswordPage = ({ user }) => {
  const [senha, setSenha] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [mensagem, setMensagem] = useState(null);
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setMensagem(null);
    if (senha.length < 6) return setMensagem({ tipo: 'erro', texto: 'A senha precisa ter pelo menos 6 caracteres.' });
    if (senha !== confirm) return setMensagem({ tipo: 'erro', texto: 'As senhas não coincidem.' });
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: senha });
      if (error) throw error;
      setMensagem({ tipo: 'sucesso', texto: 'Senha alterada! Levando você para o DuoUp...' });
      setTimeout(() => navigate('/home'), 1400);
    } catch (err) {
      const msg = (err?.message || '').toLowerCase();
      setMensagem({ tipo: 'erro', texto: msg.includes('different') ? 'A senha nova precisa ser diferente da antiga.' : 'Não foi possível trocar a senha. Peça um novo link.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="reset-page">
      <div className="reset-box login-form">
        <Logo size={38} />
        <h1>Criar senha nova</h1>
        {!user ? (
          <>
            <p className="lf-hint">Este link expirou ou já foi usado. Peça outro na tela de login, em "Esqueci minha senha".</p>
            <Link to="/login" className="hx-button lf-submit" style={{ textAlign: 'center' }}>Ir para o login</Link>
          </>
        ) : (
          <form onSubmit={submit} className="lf-form">
            {mensagem && <div className={`lf-message ${mensagem.tipo}`} role="alert">{mensagem.texto}</div>}
            <label className="lf-field">
              <span className="lf-label">Senha nova</span>
              <input className="lf-input" type="password" autoComplete="new-password" placeholder="Mínimo de 6 caracteres" required value={senha} onChange={(e) => setSenha(e.target.value)} />
            </label>
            <label className="lf-field">
              <span className="lf-label">Confirme a senha</span>
              <input className="lf-input" type="password" autoComplete="new-password" placeholder="Repita a senha" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </label>
            <button type="submit" className="hx-button lf-submit" disabled={loading}>{loading ? 'Salvando...' : 'Salvar senha'}</button>
          </form>
        )}
      </div>
    </div>
  );
};

export default ResetPasswordPage;
