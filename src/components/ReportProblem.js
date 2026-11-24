import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'react-toastify';
import { FaBug, FaImage, FaTimes } from 'react-icons/fa';
import { sendProblemReport, getLastSentryEventId } from '../sentry';
import { supabase } from '../supabase';
import { createTicket, uploadTicketImage } from '../api';
import '../styles/ReportProblem.css';

// "Reportar problema": o jogador descreve o que aconteceu (e pode anexar um print).
// Vira um ticket "Problema no site" (o suporte responde em /suporte) e também chega no
// Sentry em User Feedback, junto com os erros e a página daquele momento.
// Uso: openReportProblem() de qualquer lugar; o <ReportProblemHost /> fica montado no App.

const MAX_TEXT = 1000;
const MAX_IMAGE = 5 * 1024 * 1024;

let openFn = null;
export const reportProblemAvailable = true;
export const openReportProblem = () => openFn?.();

export const ReportProblemHost = () => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [image, setImage] = useState(null); // { name, type, data, preview }
  const [sending, setSending] = useState(false);
  const textRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => {
    openFn = () => setOpen(true);
    return () => { openFn = null; };
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => textRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, [open]);

  // libera a prévia da imagem quando ela sai
  useEffect(() => () => { if (image?.preview) URL.revokeObjectURL(image.preview); }, [image]);

  const close = () => {
    if (sending) return;
    setOpen(false);
    setText('');
    setImage(null);
  };

  const pickImage = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return toast.error('Envie uma imagem (print da tela).');
    if (file.size > MAX_IMAGE) return toast.error('Imagem muito grande. Use uma de até 5 MB.');
    const data = new Uint8Array(await file.arrayBuffer());
    setImage({ name: file.name || 'print.png', type: file.type, data, preview: URL.createObjectURL(file) });
    return undefined;
  };

  // Ctrl+V com um print na área de transferência
  const onPaste = (e) => {
    const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith('image/'));
    if (file) { e.preventDefault(); pickImage(file); }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (text.trim().length < 5) return toast.info('Conte um pouco mais do que aconteceu.');
    setSending(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth?.user?.id;
      let ticketId = null;
      if (uid) {
        const imagePath = image ? await uploadTicketImage(uid, new File([image.data], image.name, { type: image.type })) : null;
        const subject = text.trim().split('\n')[0].slice(0, 80);
        ticketId = await createTicket({
          category: 'bug',
          subject: subject.length >= 3 ? subject : 'Problema no site',
          body: text.trim().length >= 10 ? text : `${text.trim()} (relato curto)`,
          imagePath,
          pageUrl: window.location.href,
          sentryEventId: await getLastSentryEventId(),
        });
      }
      const { sent } = await sendProblemReport({ message: text, image, ticketId });
      if (!ticketId && !sent) throw new Error('Não foi possível enviar agora. Entre na sua conta ou tente de novo em instantes.');
      toast.success(ticketId
        ? `Ticket #${ticketId} aberto. Acompanhe a resposta em Suporte e denúncias.`
        : 'Problema enviado. Obrigado por ajudar a melhorar o DuoUp!');
      setSending(false);
      setOpen(false);
      setText('');
      setImage(null);
    } catch (err) {
      toast.error(err.message || 'Não foi possível enviar.');
      setSending(false);
    }
    return undefined;
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="rp-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}
          onKeyDown={(e) => { if (e.key === 'Escape') close(); }}
        >
          <motion.form
            className="rp hx-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="rp-title"
            onSubmit={submit}
            onPaste={onPaste}
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.7, 0, 0.2, 1] }}
          >
            <button type="button" className="rp-close" onClick={close} aria-label="Fechar"><FaTimes /></button>
            <div className="rp-icon"><FaBug /></div>
            <h2 id="rp-title">Reportar problema</h2>
            <p className="rp-sub">Conte o que aconteceu e o que você estava fazendo. Vira um ticket: a equipe responde em Suporte e denúncias. A página atual e os erros recentes vão junto.</p>

            <textarea
              ref={textRef}
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, MAX_TEXT))}
              placeholder="Ex.: entrei na fila de Flex, apareceu o duo, cliquei em aceitar e nada aconteceu."
              rows={5}
            />
            <div className="rp-count">{text.length}/{MAX_TEXT}</div>

            {image ? (
              <div className="rp-image">
                <img src={image.preview} alt="Print anexado" />
                <button type="button" onClick={() => setImage(null)}><FaTimes /> Remover print</button>
              </div>
            ) : (
              <button type="button" className="rp-attach" onClick={() => fileRef.current?.click()}>
                <FaImage /> Anexar print <small>ou cole com Ctrl+V</small>
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { pickImage(e.target.files?.[0]); e.target.value = ''; }} />

            <div className="rp-actions">
              <button type="button" className="hx-button ghost" onClick={close} disabled={sending}>Cancelar</button>
              <button type="submit" className="hx-button" disabled={sending}>{sending ? 'Enviando...' : 'Enviar'}</button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
