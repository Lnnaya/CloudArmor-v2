// accounts-service — owns the cloud/infrastructure inventory in its OWN database (accounts-db).
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const PORT = process.env.PORT || 5002;
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/accountsdb';
const pool = new Pool({ connectionString: DATABASE_URL });

const app = express();
app.use(cors());
app.use(express.json());

app.get('/healthz', (_req, res) => res.json({ status: 'ok', service: 'accounts-service' }));

app.get('/api/accounts', async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM cloud_accounts ORDER BY id');
    res.json(rows.map(r => ({
      id: r.id,
      name: r.name,
      provider: r.provider,
      status: r.status,
      riskScore: r.risk_score,
      assets: r.asset_count
    })));
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

app.post('/api/accounts', async (req, res) => {
  const { name, provider, status = 'Connected', riskScore = 0, assets = 0 } = req.body || {};
  if (!name || !provider) return res.status(400).json({ message: 'name and provider are required' });

  try {
    const { rows } = await pool.query(
      `INSERT INTO cloud_accounts (name, provider, status, risk_score, asset_count)
       VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [name, provider, status, riskScore, assets]
    );
    res.status(201).json({ id: rows[0].id });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

async function init() {
  await pool.query(`CREATE TABLE IF NOT EXISTS cloud_accounts (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    provider VARCHAR(50) NOT NULL,
    external_id VARCHAR(255),
    status VARCHAR(50) DEFAULT 'Connected',
    risk_score INTEGER DEFAULT 0,
    asset_count INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
  )`);
  const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM cloud_accounts');
  if (rows[0].n === 0) {
    await pool.query(`INSERT INTO cloud_accounts (name, provider, status, risk_score, asset_count) VALUES
      ('Production AWS','AWS','Connected',24,450),
      ('Azure Core Services','Azure','Connected',68,120),
      ('GCP Data Lab','GCP','Monitoring',45,85),
      ('ANCS K3s Security Lab','Kubernetes','Monitoring',72,42)`);
  }
}

(async () => {
  for (let i = 0; i < 30; i++) {
    try {
      await init();
      break;
    } catch (e) {
      console.log('accounts-db not ready, retry', e.message);
      await new Promise(r => setTimeout(r, 2000));
    }
  }
  app.listen(PORT, () => console.log(`accounts-service listening on ${PORT}`));
})();
