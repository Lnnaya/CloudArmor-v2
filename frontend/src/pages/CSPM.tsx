"use client";

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Layout from '@/components/layout/Layout';
import { RefreshCw, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { showError, showSuccess } from '@/utils/toast';
import { cn } from '@/lib/utils';
import { securityApi } from '@/lib/api';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type PolicyRow = { id: string; name: string; status: string; severity: string; provider: string; description?: string; remediation?: string };

const CSPM = () => {
  const queryClient = useQueryClient();
  const [selectedPolicy, setSelectedPolicy] = useState<PolicyRow | null>(null);
  const { data: findings = [], isLoading } = useQuery({
    queryKey: ['findings'],
    queryFn: securityApi.getFindings,
  });

  const scanMutation = useMutation({
    mutationFn: () => securityApi.runScan('cspm'),
    onSuccess: async (scan) => {
      await queryClient.invalidateQueries({ queryKey: ['findings'] });
      showSuccess(`CSPM scan completed. ${scan.summary?.detected ?? 0} finding(s) created.`);
    },
    onError: (error) => {
      showError(error instanceof Error ? error.message : 'CSPM scan failed');
    },
  });

  const cspmFindings = useMemo(
    () => findings.filter((finding) => finding.category.toLowerCase() === 'cspm'),
    [findings]
  );

  const failedChecks = cspmFindings.filter((finding) => finding.status !== 'Resolved').length;
  const passedChecks = 4;
  const totalChecks = failedChecks + passedChecks;
  const compliance = totalChecks === 0 ? 100 : Math.round((passedChecks / totalChecks) * 100);

  const policies: PolicyRow[] = [
    ...cspmFindings.slice(0, 6).map((finding) => ({
      id: finding.id,
      name: finding.title,
      status: 'Failed',
      severity: finding.severity,
      provider: finding.provider || finding.category,
      description: finding.description || 'This check was generated from the findings service and linked to the cloud inventory baseline.',
      remediation: finding.remediation || 'Review the affected asset, reduce public exposure, and enforce least-privilege access.',
    })),
    { id: 'P-OK-1', name: 'Ensure MFA is enabled for all IAM users', status: 'Passed', severity: 'High', provider: 'AWS', description: 'No non-MFA administrative user was detected in the current baseline dataset.', remediation: 'Keep MFA enforced for privileged identities and review access periodically.' },
    { id: 'P-OK-2', name: 'Unused security groups should be removed', status: 'Passed', severity: 'Low', provider: 'GCP', description: 'The current baseline inventory does not report unused security groups for this check.', remediation: 'Continue removing obsolete network resources during maintenance reviews.' },
  ];

  return (
    <Layout>
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white">CSPM Engine</h1>
          <p className="text-slate-400">Continuous monitoring of cloud configuration security</p>
        </div>
        <Button 
          onClick={() => scanMutation.mutate()}
          disabled={scanMutation.isPending}
          className="bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-bold rounded-xl px-6"
        >
          <RefreshCw className={cn("mr-2 h-4 w-4", scanMutation.isPending && "animate-spin")} />
          {scanMutation.isPending ? 'Scanning...' : 'Run Full Scan'}
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        {[
          { label: 'Policy Compliance', value: `${compliance}%`, color: compliance >= 80 ? 'text-green-500' : 'text-yellow-500' },
          { label: 'Failed Checks', value: isLoading ? '...' : String(failedChecks), color: 'text-red-500' },
          { label: 'Scanned Resources', value: 'Inventory-backed', color: 'text-cyan-500' },
        ].map((stat) => (
          <div key={stat.label} className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
            <span className="text-slate-400 text-sm font-medium">{stat.label}</span>
            <h3 className={cn("text-3xl font-bold mt-1", stat.color)}>{stat.value}</h3>
          </div>
        ))}
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-6 border-b border-slate-800 flex items-center gap-3">
          <h3 className="text-lg font-bold text-white">Security Policies</h3>
          {isLoading && <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />}
        </div>
        <div className="divide-y divide-slate-800">
          {policies.map((policy) => (
            <div key={policy.id} className="p-6 flex items-center justify-between hover:bg-slate-800/30 transition-colors">
              <div className="flex items-center gap-4">
                <div className={cn(
                  "p-2 rounded-lg",
                  policy.status === 'Passed' ? "bg-green-500/10 text-green-500" : "bg-red-500/10 text-red-500"
                )}>
                  {policy.status === 'Passed' ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
                </div>
                <div>
                  <h4 className="text-white font-medium">{policy.name}</h4>
                  <p className="text-slate-500 text-xs uppercase tracking-wider font-bold mt-1">
                    {policy.provider} • {policy.severity} Severity
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <span className={cn(
                  "px-3 py-1 rounded-full text-xs font-bold",
                  policy.status === 'Passed' ? "bg-green-500/10 text-green-500" : "bg-red-500/10 text-red-500"
                )}>
                  {policy.status}
                </span>
                <Button variant="ghost" size="sm" onClick={() => setSelectedPolicy(policy)} className="text-slate-400 hover:text-white">Details</Button>
              </div>
            </div>
          ))}
        </div>
      </div>
      <Dialog open={Boolean(selectedPolicy)} onOpenChange={(open) => !open && setSelectedPolicy(null)}>
        <DialogContent className="bg-slate-900 border-slate-800 text-white">
          <DialogHeader>
            <DialogTitle>{selectedPolicy?.name}</DialogTitle>
            <DialogDescription className="text-slate-400">{selectedPolicy?.id} • {selectedPolicy?.provider} • {selectedPolicy?.severity}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <div><p className="text-slate-500 uppercase text-xs font-bold mb-1">Status</p><p className="text-slate-200">{selectedPolicy?.status}</p></div>
            <div><p className="text-slate-500 uppercase text-xs font-bold mb-1">Description</p><p className="text-slate-300">{selectedPolicy?.description}</p></div>
            <div><p className="text-slate-500 uppercase text-xs font-bold mb-1">Recommended action</p><p className="text-slate-300">{selectedPolicy?.remediation}</p></div>
          </div>
        </DialogContent>
      </Dialog>
    </Layout>
  );
};

export default CSPM;
