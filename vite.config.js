import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite substituiu o Create React App.
// - Variáveis de ambiente: continuam com o prefixo REACT_APP_ (Supabase, Sentry), lidas com
//   import.meta.env.REACT_APP_... ; VITE_ também vale (a Vercel expõe VITE_VERCEL_ENV etc.).
// - Saída na pasta "build", como antes (a Vercel e o script do Sentry usam essa pasta).
// - Mapas do código "hidden": gerados para o Sentry, sem o link no JavaScript publicado;
//   scripts/sentry-sourcemaps.js envia e depois apaga os .map.
export default defineConfig({
  plugins: [react()],
  envPrefix: ['VITE_', 'REACT_APP_'],
  server: { port: 3000, open: true },
  preview: { port: 3000 },
  build: {
    outDir: 'build',
    sourcemap: 'hidden',
    chunkSizeWarningLimit: 1500,
    // bibliotecas grandes em arquivos próprios: mudam pouco, então o navegador
    // guarda em cache e só baixa de novo o código do DuoUp quando ele muda
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\/]node_modules[\/](react|react-dom|react-router|react-router-dom|scheduler)[\/]/.test(id)) return 'react';
          if (id.includes('@supabase')) return 'supabase';
          if (id.includes('framer-motion') || id.includes('motion-dom') || id.includes('motion-utils')) return 'motion';
          if (id.includes('gsap')) return 'gsap';
          return undefined; // o resto fica com quem usa (three.js segue só na cena 3D)
        },
      },
    },
  },
});
