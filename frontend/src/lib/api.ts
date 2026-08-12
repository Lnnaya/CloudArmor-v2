"use client";

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export type User = { email: string; role: string };
export type LoginResponse = { token: string; user: User };
export type CloudAccount = { id: string | number; name: string; provider: string; status: string; riskScore: number; assets: number };
export type Finding = {
  id: string;
  title: string;
  severity: 'Critical' | 'High' | 'Medium' | 'Low' | string;
  category: string;
  status: string;
  asset: string;
  provider?: string;
  accountId?: string | number | null;
  description?: string;
  remediation?: string;
  createdAt?: string;
};
export type ContainerImage = { id: string; name: string; tag: string; critical: number; high: number; medium: number; status: string; lastScannedAt?: string };
export type ScanFinding = {
  id: string;
  rule: string;
  title: string;
  description: string;
  severity: string;
  category: string;
  asset: string;
  provider?: string;
  line?: number | null;
  file?: string;
  remediation?: string | null;
};
export type ScanResponse = {
  message: string;
  scanId: number;
  type: string;
  findingId: string | null;
  findings?: ScanFinding[];
  summary?: { checked: number | string; detected: number };
};

const clearSession = () => {
  localStorage.removeItem('cloud_armor_token');
  localStorage.removeItem('user_role');
  localStorage.removeItem('user_email');
};

export const apiFetch = async <T>(endpoint: string, options: RequestInit = {}): Promise<T> => {
  const token = localStorage.getItem('cloud_armor_token');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, { ...options, headers });
  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json().catch(() => ({}))
    : await response.text().catch(() => '');

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) clearSession();
    const message = typeof payload === 'object' && payload !== null && 'message' in payload
      ? String((payload as { message?: unknown }).message)
      : `API request failed with status ${response.status}`;
    throw new Error(message);
  }
  return payload as T;
};

export const authApi = {
  login: (credentials: { email: string; password: string }) => apiFetch<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  }),
  me: () => apiFetch<User>('/auth/me'),
};

export const securityApi = {
  getFindings: () => apiFetch<Finding[]>('/findings'),
  getAccounts: () => apiFetch<CloudAccount[]>('/accounts'),
  getContainerImages: () => apiFetch<ContainerImage[]>('/containers/images'),
  runScan: (type: 'cspm' | 'iac' | 'container' | string, payload?: unknown) => apiFetch<ScanResponse>(`/scans/${type}`, {
    method: 'POST',
    body: payload ? JSON.stringify(payload) : JSON.stringify({}),
  }),
};
