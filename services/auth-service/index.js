// auth-service — issues JWTs. Owns the `users` table in its OWN database (auth-db).
const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const PORT = process.env.PORT || 5001;
const JWT_SECRET = process.env.JWT_SECRET || 'k3sT9c1b7e5a4d8m6p0q4r8t2v6x1z5c';
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/authdb';

const pool = new Pool({ connectionString: DATABASE_URL });
const app = express();
app.use(cors());
app.use(express.json());

app.get('/healthz', (_req, res) => res.json({ status: 'ok', service: 'auth-service' }));

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  try {
    const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = rows[0];
    if (!user) return res.status(401).json({ message: 'Invalid credentials' });
    const ok = await bcrypt.compare(password || '', user.password_hash);
    if (!ok) return res.status(401).json({ message: 'Invalid credentials' });
    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '24h' });
    res.json({ token, user: { email: user.email, role: user.role } });
  } catch (e) {
    console.error('login error', e.message);
    res.status(500).json({ message: 'Server error' });
  }
});

app.get('/api/auth/me', (req, res) => {
  const token = (req.headers['authorization'] || '').split(' ')[1];
  if (!token) return res.sendStatus(401);
  try {
    const user = jwt.verify(token, JWT_SECRET);
    res.json({ email: user.email, role: user.role });
  } catch { res.sendStatus(403); }
});

async function init() {
  await pool.query(`CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255),
    role VARCHAR(50) DEFAULT 'Analyst',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
  )`);
  // Seed a default administrator account on first run.
  const hash = await bcrypt.hash('password123', 10);
  await pool.query(
    `INSERT INTO users (email, password_hash, full_name, role)
     VALUES ($1,$2,$3,'Admin') ON CONFLICT (email) DO NOTHING`,
    ['admin@ancs.gov.tn', hash, 'ANCS Admin']);
}

(async () => {
  for (let i = 0; i < 30; i++) {
    try { await init(); break; }
    catch (e) { console.log('auth-db not ready, retry', e.message); await new Promise(r => setTimeout(r, 2000)); }
  }
  app.listen(PORT, () => console.log(`auth-service listening on ${PORT}`));
})();
