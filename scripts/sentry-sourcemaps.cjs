// Roda depois do "vite build" (veja o script "build" no package.json).
//
// 1. Com SENTRY_AUTH_TOKEN (configurado na Vercel), manda os mapas do código para o Sentry,
//    para os erros mostrarem o arquivo e a linha do nosso código em vez do código comprimido.
// 2. Sempre apaga os arquivos .map da pasta build: assim o código-fonte não fica público no site.
//
// Sem o token (ex.: build no seu computador), só apaga os .map.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ORG = process.env.SENTRY_ORG || 'matozinhos-mg';
const PROJECT = process.env.SENTRY_PROJECT || 'duoup';
// o Vite coloca JavaScript e CSS juntos em build/assets
const JS_DIR = path.join(__dirname, '..', 'build', 'assets');
const CSS_DIR = JS_DIR;

const cli = path.join(__dirname, '..', 'node_modules', '.bin', process.platform === 'win32' ? 'sentry-cli.cmd' : 'sentry-cli');
const run = (args) => execFileSync(cli, args, { stdio: 'inherit', shell: process.platform === 'win32' });

if (!fs.existsSync(JS_DIR)) {
  console.error('[sentry] pasta build/assets não encontrada. O build rodou?');
  process.exit(1);
}

if (process.env.SENTRY_AUTH_TOKEN) {
  // mesma versão que o site informa ao Sentry (src/sentry.js)
  const release = process.env.VERCEL_GIT_COMMIT_SHA || undefined;
  try {
    // marca cada arquivo com um id que liga o erro ao mapa certo, mesmo sem release
    run(['sourcemaps', 'inject', JS_DIR]);
    const upload = ['sourcemaps', 'upload', '--org', ORG, '--project', PROJECT];
    if (release) upload.push('--release', release);
    upload.push(JS_DIR);
    run(upload);
    console.log('[sentry] mapas do código enviados.');
  } catch (err) {
    // não derruba o deploy por causa do Sentry
    console.warn('[sentry] não foi possível enviar os mapas do código:', err.message);
  }
} else {
  console.log('[sentry] SENTRY_AUTH_TOKEN ausente: mapas do código não enviados.');
}

// apaga os .map e a linha que aponta para eles
let removed = 0;
for (const dir of [...new Set([JS_DIR, CSS_DIR])]) {
  if (!fs.existsSync(dir)) continue;
  for (const file of fs.readdirSync(dir)) {
    const full = path.join(dir, file);
    if (file.endsWith('.map')) {
      fs.unlinkSync(full);
      removed += 1;
    } else if (/\.(js|css)$/.test(file)) {
      const text = fs.readFileSync(full, 'utf8');
      const cleaned = text.replace(/\n?\/[/*]# sourceMappingURL=.*?(\*\/)?\s*$/, '');
      if (cleaned !== text) fs.writeFileSync(full, cleaned);
    }
  }
}
console.log(`[sentry] ${removed} arquivos .map removidos da pasta build.`);
