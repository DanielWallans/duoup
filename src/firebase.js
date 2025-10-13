// Configuração do Firebase (colocada diretamente a pedido)
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// === SUA CONFIGURAÇÃO (fornecida) ===
const firebaseConfig = {
  apiKey: "AIzaSyAQu4J9kktIcKx7VBrSBEpLL4mZyb66lC8",
  authDomain: "duoup-56085.firebaseapp.com",
  projectId: "duoup-56085",
  storageBucket: "duoup-56085.firebasestorage.app",
  messagingSenderId: "830498985747",
  appId: "1:830498985747:web:85678168037d168e636ce6"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

export { auth, db };
