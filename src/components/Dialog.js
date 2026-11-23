import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FaExclamationTriangle, FaQuestionCircle } from 'react-icons/fa';
import '../styles/Dialog.css';

// Diálogos no estilo do site, no lugar de window.confirm e window.prompt.
// Uso:  if (!(await confirmDialog({ title, message, confirmLabel, danger: true }))) return;
//       const texto = await promptDialog({ title, message, placeholder });  // null = cancelou
// O <DialogHost /> fica montado uma vez no App.

let open = null; // função registrada pelo DialogHost

const ask = (opts) => new Promise((resolve) => {
  if (!open) {
    // sem host montado (ex.: testes): volta para o diálogo do navegador
    resolve(opts.input ? window.prompt(opts.message) : window.confirm(opts.message));
    return;
  }
  open({ ...opts, resolve });
});

export const confirmDialog = ({ title = 'Tem certeza?', message = '', confirmLabel = 'Confirmar', cancelLabel = 'Cancelar', danger = false } = {}) =>
  ask({ title, message, confirmLabel, cancelLabel, danger });

// requireText: só libera o botão quando a pessoa digita exatamente esse texto (ex.: EXCLUIR)
export const promptDialog = ({ title, message = '', placeholder = '', confirmLabel = 'Confirmar', cancelLabel = 'Cancelar', danger = false, requireText = null } = {}) =>
  ask({ title, message, placeholder, confirmLabel, cancelLabel, danger, requireText, input: true });

export const DialogHost = () => {
  const [dlg, setDlg] = useState(null);
  const [text, setText] = useState('');
  const inputRef = useRef(null);
  const confirmRef = useRef(null);

  useEffect(() => {
    open = (opts) => { setText(''); setDlg(opts); };
    return () => { open = null; };
  }, []);

  useEffect(() => {
    if (!dlg) return undefined;
    const t = setTimeout(() => (dlg.input ? inputRef.current : confirmRef.current)?.focus(), 60);
    return () => clearTimeout(t);
  }, [dlg]);

  const close = (ok) => {
    if (!dlg) return;
    const value = dlg.input ? (ok ? text : null) : ok;
    dlg.resolve(value);
    setDlg(null);
  };

  const blocked = dlg?.input && dlg.requireText && text.trim().toUpperCase() !== dlg.requireText.toUpperCase();

  const onKey = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(false); }
    if (e.key === 'Enter' && dlg?.input && !blocked) { e.preventDefault(); close(true); }
  };

  return (
    <AnimatePresence>
      {dlg && (
        <motion.div
          className="dlg-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) close(false); }}
          onKeyDown={onKey}
        >
          <motion.div
            className={`dlg hx-panel ${dlg.danger ? 'danger' : ''}`}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="dlg-title"
            aria-describedby="dlg-msg"
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.7, 0, 0.2, 1] }}
          >
            <div className="dlg-icon">{dlg.danger ? <FaExclamationTriangle /> : <FaQuestionCircle />}</div>
            <h2 id="dlg-title">{dlg.title}</h2>
            {dlg.message && <p id="dlg-msg">{dlg.message}</p>}
            {dlg.input && (
              <input
                ref={inputRef}
                className="dlg-input"
                value={text}
                placeholder={dlg.placeholder || dlg.requireText || ''}
                onChange={(e) => setText(e.target.value)}
                autoComplete="off"
              />
            )}
            <div className="dlg-actions">
              <button className="hx-button ghost" onClick={() => close(false)}>{dlg.cancelLabel}</button>
              <button ref={confirmRef} className={`hx-button ${dlg.danger ? 'dlg-danger' : ''}`} disabled={blocked} onClick={() => close(true)}>
                {dlg.confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
