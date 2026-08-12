
const express = require('express');
const cors = require('cors');

const PORT = process.env.PORT || 5004;
const FINDINGS_SERVICE_URL = process.env.FINDINGS_SERVICE_URL || 'http://localhost:5003';
const ACCOUNTS_SERVICE_URL = process.env.ACCOUNTS_SERVICE_URL || ''; // optional

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/healthz', (_req, res) => res.json({ status: 'ok', service: 'workload-service' }));

const severityRank = { Low: 1, Medium: 2, High: 3, Critical: 4 };

function lineOf(content, pattern) {
  const lines = String(content || '').split(/\r?\n/);
  const index = lines.findIndex((line) => pattern.test(line));
  return index >= 0 ? index + 1 : null;
}

function analyzeIaC(fileName, content) {
  const text = String(content || '');
  const findings = [];

  const rules = [
    {
      id: 'IAC-001',
      title: 'Public network exposure detected in IaC file',
      description: 'The file contains an unrestricted network range such as 0.0.0.0/0. Review ingress rules, firewall rules, or source ranges before deployment.',
      severity: 'High',
      pattern: /(0\.0\.0\.0\/0|::\/0)/i,
      remediation: 'Restrict the source range to trusted administrative networks or use private access paths.',
    },
    {
      id: 'IAC-002',
      title: 'Hardcoded secret-like value detected in IaC file',
      description: 'The file contains a value that looks like a hardcoded access key, secret key, token, password, private key, or client secret.',
      severity: 'Critical',
      pattern: /(aws_access_key|aws_secret_key|access_key\s*=|secret_key\s*=|client_secret|private_key|password\s*=|AKIA[0-9A-Z]{16})/i,
      remediation: 'Move sensitive values to a secret manager and inject them at runtime through controlled mechanisms.',
    },
    {
      id: 'IAC-003',
      title: 'Privileged Kubernetes container configuration detected',
      description: 'A Kubernetes workload appears to enable privileged mode or privilege escalation.',
      severity: 'High',
      pattern: /(privileged:\s*true|allowPrivilegeEscalation:\s*true|runAsUser:\s*0)/i,
      remediation: 'Run containers as non-root users and disable privileged mode and privilege escalation unless strictly required.',
    },
    {
      id: 'IAC-004',
      title: 'Container image uses a mutable latest tag',
      description: 'The manifest references a container image with the latest tag, which reduces deployment reproducibility.',
      severity: 'Medium',
      pattern: /image:\s*[^\s]+:latest/i,
      remediation: 'Pin images to immutable version tags or digests.',
    },
    {
      id: 'IAC-005',
      title: 'Public storage configuration detected',
      description: 'The file appears to configure public access for a storage bucket or object.',
      severity: 'High',
      pattern: /(acl\s*=\s*["']public-read["']|publicly_accessible\s*=\s*true|block_public_acls\s*=\s*false)/i,
      remediation: 'Disable public access by default and expose storage only through explicit, reviewed policies.',
    },
  ];

  for (const rule of rules) {
    const line = lineOf(text, rule.pattern);
    if (line !== null) {
      findings.push({
        ruleId: rule.id,
        title: rule.title,
        description: rule.description,
        severity: rule.severity,
        category: 'IaC',
        asset_id: fileName,
        provider: 'Repository',
        line,
        file: fileName,
        remediation: rule.remediation,
      });
    }
  }

  findings.sort((a, b) => severityRank[b.severity] - severityRank[a.severity]);
  return findings;
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`GET ${url} failed with ${response.status}`);
  return response.json();
}

async function getAccounts() {
  if (!ACCOUNTS_SERVICE_URL) return [];
  try {
    return await fetchJson(`${ACCOUNTS_SERVICE_URL}/api/accounts`);
  } catch (e) {
    console.log('accounts lookup failed', e.message);
    return [];
  }
}

async function postFinding(finding) {
  const response = await fetch(`${FINDINGS_SERVICE_URL}/api/findings`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(finding),
  });
  if (!response.ok) throw new Error(`findings post failed with ${response.status}`);
  return response.json();
}

function buildCspmFindings(accounts) {
  const riskyAccounts = accounts
    .filter((account) => Number(account.riskScore || 0) >= 50)
    .sort((a, b) => Number(b.riskScore || 0) - Number(a.riskScore || 0));

  if (riskyAccounts.length === 0) return [];

  return riskyAccounts.slice(0, 2).map((account) => {
    const score = Number(account.riskScore || 0);
    return {
      title: `${account.provider} account has elevated cloud posture risk`,
      description: `${account.name} currently has a risk score of ${score}/100 with ${account.assets || 0} tracked assets. The baseline CSPM check recommends reviewing exposed services, IAM settings, and storage access policies.`,
      severity: score >= 70 ? 'High' : 'Medium',
      category: 'CSPM',
      asset_id: account.name,
      provider: account.provider,
      account_id: account.id,
      remediation_steps: 'Review high-risk configuration items, restrict public exposure, and enforce least-privilege access.',
    };
  });
}

async function buildContainerFindings() {
  let images = [];
  try {
    images = await fetchJson(`${FINDINGS_SERVICE_URL}/api/containers/images`);
  } catch (e) {
    console.log('container image lookup failed', e.message);
  }

  const candidates = images
    .map((image) => ({
      ...image,
      score: Number(image.critical || 0) * 100 + Number(image.high || 0) * 10 + Number(image.medium || 0),
    }))
    .filter((image) => image.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);

  return candidates.map((image) => ({
    title: `Container image ${image.name}:${image.tag} requires vulnerability remediation`,
    description: `The current image evidence shows ${image.critical} critical, ${image.high} high, and ${image.medium} medium vulnerabilities for ${image.name}:${image.tag}.`,
    severity: Number(image.critical || 0) > 0 ? 'Critical' : Number(image.high || 0) > 5 ? 'High' : 'Medium',
    category: 'Container',
    asset_id: `${image.name}:${image.tag}`,
    provider: 'Internal Registry',
    remediation_steps: 'Rebuild the image from an updated base image, patch vulnerable packages, and rescan before promotion.',
  }));
}

app.post('/api/scans/:type', async (req, res) => {
  const requestedType = (req.params.type || 'cspm').toUpperCase();
  const type = requestedType === 'IAC' ? 'IAC' : requestedType === 'CONTAINER' ? 'CONTAINER' : 'CSPM';
  const scanId = Date.now();

  try {
    let detectedFindings = [];

    if (type === 'IAC') {
      const { fileName = 'uploaded-iac-file', content = '' } = req.body || {};
      if (!content || typeof content !== 'string') {
        return res.status(400).json({ message: 'IaC scan requires a text file content.' });
      }
      detectedFindings = analyzeIaC(String(fileName || 'uploaded-iac-file'), content);
    } else if (type === 'CONTAINER') {
      detectedFindings = await buildContainerFindings();
    } else {
      const accounts = await getAccounts();
      detectedFindings = buildCspmFindings(accounts);
    }

    const recorded = [];
    for (const finding of detectedFindings) {
      const created = await postFinding(finding);
      recorded.push({
        id: created.id,
        rule: finding.ruleId || finding.category,
        title: finding.title,
        description: finding.description,
        severity: finding.severity,
        category: finding.category,
        asset: finding.asset_id,
        provider: finding.provider,
        line: finding.line || null,
        file: finding.file || finding.asset_id,
        remediation: finding.remediation || finding.remediation_steps || null,
      });
    }

    res.json({
      message: recorded.length > 0 ? 'Scan completed' : 'Scan completed with no new findings',
      scanId,
      type,
      findingId: recorded[0]?.id || null,
      findings: recorded,
      summary: {
        checked: type === 'IAC' ? 5 : type === 'CONTAINER' ? 'container-images' : 'cloud-accounts',
        detected: recorded.length,
      },
    });
  } catch (e) {
    console.log('scan failed', e.message);
    res.status(500).json({ message: e.message });
  }
});

app.listen(PORT, () => console.log(`workload-service listening on ${PORT}`));
