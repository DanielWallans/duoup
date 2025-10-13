const express = require('express');
const path = require('path');
const bcrypt = require('bcryptjs');
const cors = require('cors');
const Database = require('better-sqlite3');

const app = express();
app.use(cors());
app.use(express.json());

const DB_FILE = path.join(__dirname, 'db.sqlite');
const db = new Database(DB_FILE);

// Inicializar tabela users
db.prepare(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    senhaHash TEXT NOT NULL
  )
`).run();

app.post('/api/register', async (req, res) => {
  const { email, senha } = req.body;
  if (!email || !senha) return res.status(400).json({ error: 'Email e senha são obrigatórios' });

  try {
    const hash = await bcrypt.hash(senha, 10);
    const stmt = db.prepare('INSERT INTO users (email, senhaHash) VALUES (?, ?)');
    const info = stmt.run(email.toLowerCase(), hash);
    res.json({ ok: true, user: { id: info.lastInsertRowid, email } });
  } catch (err) {
    if (err && err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ error: 'Usuário já existe' });
    }
    console.error(err);
    res.status(500).json({ error: 'Erro interno' });
  }
});

app.post('/api/login', async (req, res) => {
  const { email, senha } = req.body;
  if (!email || !senha) return res.status(400).json({ error: 'Email e senha são obrigatórios' });

  try {
    const row = db.prepare('SELECT id, email, senhaHash FROM users WHERE email = ?').get(email.toLowerCase());
    if (!row) return res.status(401).json({ error: 'Credenciais inválidas' });

    const ok = await bcrypt.compare(senha, row.senhaHash);
    if (!ok) return res.status(401).json({ error: 'Credenciais inválidas' });

    res.json({ ok: true, user: { id: row.id, email: row.email } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erro interno' });
  }
});

const PORT = 4000;
app.listen(PORT, () => console.log(`Auth server rodando em http://localhost:${PORT}`));
