// Monitoramento de erros com o Sentry.
// Só liga quando REACT_APP_SENTRY_DSN está configurado (na Vercel e, se quiser, no .env.local).
// A biblioteca é carregada à parte, depois da página abrir, para não pesar no carregamento.
// Sem o DSN, nada é baixado nem enviado.
import React from 'react';

const dsn = import.meta.env.REACT_APP_SENTRY_DSN;
export const sentryEnabled = !!dsn;

let sentry = null;            // módulo carregado
let pendingUser;              // usuário definido antes do módulo chegar
const pendingErrors = [];     // erros capturados antes do módulo chegar

// tira e-mails e tokens de qualquer texto antes de enviar
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const TOKEN = /(access_token|refresh_token|apikey|token)=[^&\s]+/gi;
const scrub = (text) => (typeof text === 'string' ? text.replace(EMAIL, '[email]').replace(TOKEN, '$1=[removido]') : text);

let ready = null; // promessa que resolve com o módulo já iniciado

export function initSentry() {
  if (!dsn) return null;
  if (ready) return ready;
  ready = import('./sentryClient').then((S) => {
    S.init({
      dsn,
      // a Vercel expõe VITE_VERCEL_* (projetos Vite) ou REACT_APP_VERCEL_* (projetos antigos)
      environment: import.meta.env.VITE_VERCEL_ENV || import.meta.env.REACT_APP_VERCEL_ENV || import.meta.env.MODE,
      release: import.meta.env.VITE_VERCEL_GIT_COMMIT_SHA || import.meta.env.REACT_APP_VERCEL_GIT_COMMIT_SHA || undefined,
      sendDefaultPii: false,
      // ruídos comuns do navegador que não são erro do DuoUp
      ignoreErrors: [
        'ResizeObserver loop limit exceeded',
        'ResizeObserver loop completed with undelivered notifications',
        'Non-Error promise rejection captured',
        /Loading chunk \d+ failed/,
        'AbortError',
      ],
      denyUrls: [/extensions\//i, /^chrome:\/\//i, /^chrome-extension:\/\//i, /^moz-extension:\/\//i],
      beforeSend(event) {
        if (event.message) event.message = scrub(event.message);
        event.exception?.values?.forEach((v) => { v.value = scrub(v.value); });
        if (event.request?.url) event.request.url = scrub(event.request.url);
        // só id e nickname: nunca e-mail nem IP
        if (event.user) event.user = { id: event.user.id, ...(event.user.username ? { username: event.user.username } : {}) };
        return event;
      },
      beforeBreadcrumb(crumb) {
        if (crumb.message) crumb.message = scrub(crumb.message);
        if (crumb.data?.url) crumb.data.url = scrub(crumb.data.url);
        return crumb;
      },
    });
    sentry = S;
    if (pendingUser !== undefined) S.setUser(pendingUser);
    pendingErrors.splice(0).forEach(([err, ctx]) => S.captureException(err, ctx));
    return S;
  }).catch(() => null); // sem rede ou bloqueado por extensão: segue sem monitoramento
  return ready;
}

// "Reportar problema": vira um item em User Feedback no Sentry, ligado ao último erro
// e à página em que a pessoa estava. image: { name, data: Uint8Array, type } (opcional)
// Devolve { sent, lastEventId }; sent = false quando o Sentry está desligado ou bloqueado.
export async function sendProblemReport({ message, image, ticketId }) {
  const S = await initSentry();
  if (!S) return { sent: false, lastEventId: null };
  const hint = image ? { attachments: [{ filename: image.name, data: image.data, contentType: image.type }] } : undefined;
  const lastEventId = S.lastEventId() || null;
  S.captureFeedback({
    message: (ticketId ? `[Ticket #${ticketId}] ` : '') + message.trim(),
    name: currentNickname || undefined, // aparece no lugar de "Anonymous User"
    url: window.location.href,
    associatedEventId: lastEventId || undefined,
  }, hint);
  return { sent: true, lastEventId };
}

// id do último erro registrado (vai junto no ticket para achar no Sentry)
export async function getLastSentryEventId() {
  const S = await initSentry();
  return S ? S.lastEventId() || null : null;
}

// identifica pelo id e pelo nickname (público no DuoUp), nunca pelo e-mail
let currentNickname = null;
export function setSentryUser(uid, nickname) {
  if (!dsn) return;
  currentNickname = uid ? nickname || null : null;
  const u = uid ? { id: uid, ...(nickname ? { username: nickname } : {}) } : null;
  if (sentry) sentry.setUser(u); else pendingUser = u;
}

export function captureError(err, ctx) {
  if (!dsn) return;
  if (sentry) sentry.captureException(err, ctx); else pendingErrors.push([err, ctx]);
}

// Se algo quebrar a tela, mostra o fallback no lugar da página em branco e registra o erro
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    captureError(error, { contexts: { react: { componentStack: info?.componentStack } } });
  }

  render() {
    if (this.state.error) return this.props.fallback({ resetError: () => this.setState({ error: null }) });
    return this.props.children;
  }
}
