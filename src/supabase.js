import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.REACT_APP_SUPABASE_URL;
const supabaseAnonKey = process.env.REACT_APP_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey || supabaseUrl.includes('SEU-PROJETO')) {
  // eslint-disable-next-line no-console
  console.error('Configure REACT_APP_SUPABASE_URL e REACT_APP_SUPABASE_ANON_KEY no arquivo .env.local');
}

// realtime.worker: o "batimento" da conexão do Realtime roda num Web Worker, que o Chrome não
// desacelera quando a aba fica escondida. Assim a fila recebe o duo na hora mesmo em segundo plano.
export const supabase = createClient(supabaseUrl || 'http://localhost', supabaseAnonKey || 'missing-key', {
  realtime: { worker: true },
});
