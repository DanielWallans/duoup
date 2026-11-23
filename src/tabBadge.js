// Título e ícone da aba do navegador, num lugar só.
// Cada parte do site informa seus avisos (notificações, mensagens) e a fila pode trocar
// o título e o ícone; aqui tudo é combinado: "(3) DuoUp" e um ponto vermelho no ícone.

const counts = {};
let baseTitle = 'DuoUp';
let customIcon = null; // ícone da fila (data URL) ou null
let originals = null;  // [link, href, type] dos ícones do index.html

const BADGE_ICON = (() => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
    + '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3d1"/><stop offset=".55" stop-color="#d4af6a"/><stop offset="1" stop-color="#8a6a30"/></linearGradient>'
    + '<linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9fbff"/><stop offset="1" stop-color="#2aa7b5"/></linearGradient></defs>'
    + '<path d="M32 2 58 17v30L32 62 6 47V17Z" fill="#0b1424" stroke="url(#g)" stroke-width="3" stroke-linejoin="round"/>'
    + '<path d="M18 42 32 30l14 12-4.5 4L32 38l-9.5 8Z" fill="url(#a)"/><path d="M18 30 32 18l14 12-4.5 4L32 26l-9.5 8Z" fill="url(#g)"/>'
    + '<circle cx="49" cy="15" r="13" fill="#e25563" stroke="#0b1424" stroke-width="3"/></svg>';
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
})();

const iconLinks = () => {
  const links = [...document.querySelectorAll('link[rel~="icon"]')];
  if (!originals) originals = links.map((l) => [l, l.getAttribute('href'), l.getAttribute('type')]);
  return links;
};

const total = () => Object.values(counts).reduce((a, b) => a + b, 0);

function apply() {
  const n = total();
  document.title = n > 0 ? `(${n > 9 ? '9+' : n}) ${baseTitle}` : baseTitle;

  const links = iconLinks();
  const href = customIcon || (n > 0 ? BADGE_ICON : null);
  if (href) {
    links.forEach((l) => { l.setAttribute('type', 'image/svg+xml'); l.setAttribute('href', href); });
  } else {
    originals.forEach(([l, h, t]) => {
      if (t) l.setAttribute('type', t); else l.removeAttribute('type');
      l.setAttribute('href', h);
    });
  }
}

// quantos avisos uma parte do site tem (ex.: 'notificacoes', 'mensagens')
export function setTabCount(source, n) {
  if ((counts[source] || 0) === n) return;
  counts[source] = n;
  apply();
}

// título base, sem o contador (null volta para "DuoUp")
export function setTabTitle(title) {
  baseTitle = title || 'DuoUp';
  apply();
}

// ícone próprio (a fila usa o anel de progresso); null volta para o normal
export function setTabIcon(href) {
  customIcon = href || null;
  apply();
}
