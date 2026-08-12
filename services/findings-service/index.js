// findings-service — owns security findings + container-image evidence in its OWN database (findings-db).
// POST /api/findings persists a finding (called by workload-service).
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const PORT = process.env.PORT || 5003;
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/findingsdb';
const pool = new Pool({ connectionString: DATABASE_URL });

const app = express();
app.use(cors());
app.use(express.json());

const formatFindingId = (id) => `F-${String(Number(id) + 100).padStart(3, '0')}`;

app.get('/healthz', (_req, res) => res.json({ status: 'ok', service: 'findings-service' }));

app.get('/api/findings', async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM findings ORDER BY created_at DESC, id DESC');
    res.json(rows.map(r => ({
      id: formatFindingId(r.id),
      title: r.title,
      severity: r.severity,
      category: r.category,
      status: r.status,
      asset: r.asset_id,
      provider: r.provider || r.category,
      accountId: r.account_id,
      description: r.description || '',
      remediation: r.remediation_steps || '',
      createdAt: r.created_at
    })));
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// Persist a new finding.
app.post('/api/findings', async (req, res) => {
  const {
    title,
    description = '',
    severity = 'Medium',
    category = 'CSPM',
    status = 'Open',
    asset_id = null,
    provider = null,
    account_id = null,
    remediation_steps = null
  } = req.body || {};

  if (!title || typeof title !== 'string') {
    return res.status(400).json({ message: 'title is required' });
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO findings (title, description, severity, category, status, asset_id, provider, account_id, remediation_steps)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [title, description, severity, category, status, asset_id, provider, account_id, remediation_steps]
    );
    res.status(201).json({ id: formatFindingId(rows[0].id) });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

app.get('/api/containers/images', async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM container_images ORDER BY id');
    res.json(rows.map(r => ({
      id: `img-${r.id}`,
      name: r.name,
      tag: r.tag,
      critical: r.critical_vulns,
      high: r.high_vulns,
      medium: r.medium_vulns,
      status: r.scan_status,
      lastScannedAt: r.last_scanned_at
    })));
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

async function init() {
  await pool.query(`CREATE TABLE IF NOT EXISTS findings (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    severity VARCHAR(20) NOT NULL,
    category VARCHAR(50) NOT NULL,
    status VARCHAR(20) DEFAULT 'Open',
    asset_id VARCHAR(255),
    provider VARCHAR(50),
    account_id INTEGER,
    remediation_steps TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
  )`);
  await pool.query('ALTER TABLE findings ADD COLUMN IF NOT EXISTS provider VARCHAR(50)');

  await pool.query(`CREATE TABLE IF NOT EXISTS container_images (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    tag VARCHAR(100) NOT NULL,
    critical_vulns INTEGER DEFAULT 0,
    high_vulns INTEGER DEFAULT 0,
    medium_vulns INTEGER DEFAULT 0,
    scan_status VARCHAR(20) DEFAULT 'Pending',
    last_scanned_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
  )`);

  const a = await pool.query('SELECT COUNT(*)::int AS n FROM findings');
  if (a.rows[0].n === 0) {
    await pool.query(`INSERT INTO findings
      (title, description, severity, category, status, asset_id, provider)
      VALUES
      ('S3 Bucket Publicly Accessible','Bucket policy allows public read access to a backup bucket.','Critical','CSPM','Open','prod-backups','AWS'),
      ('Hardcoded Cloud Credentials in Terraform','A sample IaC file contains a hardcoded access key pattern.','High','IaC','Open','main.tf','Git'),
      ('Critical Vulnerability in Nginx Image','The container image ships with several critical CVEs.','Critical','Container','In Progress','nginx:1.19','DockerHub'),
      ('Unrestricted SSH Access (0.0.0.0/0)','Security group allows SSH from the Internet.','High','CSPM','Open','web-server-sg','Azure'),
      ('Kubernetes Secret Mounted by Default ServiceAccount','A workload can access a secret through a broad default service account.','Medium','Kubernetes','Open','auth-service','K3s')`);
  }

  const b = await pool.query('SELECT COUNT(*)::int AS n FROM container_images');
  if (b.rows[0].n === 0) {
    await pool.query(`INSERT INTO container_images
      (name, tag, critical_vulns, high_vulns, medium_vulns, scan_status, last_scanned_at)
      VALUES
      ('api-gateway','v0',2,14,32,'Failing',CURRENT_TIMESTAMP),
      ('auth-service','v0',0,2,15,'Warning',CURRENT_TIMESTAMP),
      ('accounts-service','v0',0,1,8,'Passing',CURRENT_TIMESTAMP),
      ('findings-service','v0',1,5,19,'Failing',CURRENT_TIMESTAMP),
      ('workload-service','v0',0,4,11,'Warning',CURRENT_TIMESTAMP),
      ('frontend','v0',0,3,7,'Warning',CURRENT_TIMESTAMP)`);
  }
}

(async () => {
  for (let i = 0; i < 30; i++) {
    try {
      await init();
      break;
    } catch (e) {
      console.log('findings-db not ready, retry', e.message);
      await new Promise(r => setTimeout(r, 2000));
    }
  }
  app.listen(PORT, () => console.log(`findings-service listening on ${PORT}`));
})();
