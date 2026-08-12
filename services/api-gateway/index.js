// api-gateway — single north-south entrypoint. Verifies the JWT at the edge (except for
// /api/auth/login) and forwards each /api/* prefix to the right service, preserving path.
// Uses Node's built-in global fetch (Node 18+).
const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');

const PORT = process.env.PORT || 8080;
const JWT_SECRET = process.env.JWT_SECRET || 'k3sT9c1b7e5a4d8m6p0q4r8t2v6x1z5c';

const ROUTES = [
  { prefix: '/api/auth',       target: process.env.AUTH_URL     || 'http://localhost:5001' },
  { prefix: '/api/accounts',   target: process.env.ACCOUNTS_URL || 'http://localhost:5002' },
  { prefix: '/api/findings',   target: process.env.FINDINGS_URL || 'http://localhost:5003' },
  { prefix: '/api/containers', target: process.env.FINDINGS_URL || 'http://localhost:5003' },
  { prefix: '/api/scans',      target: process.env.WORKLOAD_URL  || 'http://localhost:5004' },
];

const app = express();
app.use(cors());
app.use(express.json());

app.get('/healthz', (_req, res) => res.json({ status: 'ok', service: 'api-gateway' }));

app.use(async (req, res) => {
  const route = ROUTES.find(r => req.path.startsWith(r.prefix));
  if (!route) return res.status(404).json({ message: 'No route for ' + req.path });

  // Edge authentication: everything except the login endpoint requires a valid JWT.
  if (req.path !== '/api/auth/login') {
    const token = (req.headers['authorization'] || '').split(' ')[1];
    if (!token) return res.sendStatus(401);
    try { jwt.verify(token, JWT_SECRET); } catch { return res.sendStatus(403); }
  }

  const init = { method: req.method, headers: { 'content-type': 'application/json' } };
  if (req.headers.authorization) init.headers.authorization = req.headers.authorization;
  if (!['GET', 'HEAD'].includes(req.method)) init.body = JSON.stringify(req.body || {});

  try {
    const upstream = await fetch(route.target + req.originalUrl, init);
    const body = await upstream.text();
    res.status(upstream.status);
    res.set('content-type', upstream.headers.get('content-type') || 'application/json');
    res.send(body);
  } catch (e) {
    res.status(502).json({ message: 'Bad gateway', target: route.target, error: e.message });
  }
});

app.listen(PORT, () => console.log(`api-gateway listening on ${PORT}`));
