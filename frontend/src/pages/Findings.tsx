import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Layout from '@/components/layout/Layout';
import { Search, Download, ExternalLink, Loader2, AlertCircle } from 'lucide-react';
import { securityApi } from '@/lib/api';
import type { Finding } from '@/lib/api';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

const csvEscape = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;

const exportFindingsCsv = (findings: Finding[]) => {
  const header = ['id', 'title', 'severity', 'category', 'asset', 'provider', 'status'];
  const rows = findings.map((finding) => [
    finding.id,
    finding.title,
    finding.severity,
    finding.category,
    finding.asset,
    finding.provider || '',
    finding.status,
  ]);
  const csv = [header, ...rows].map((row) => row.map(csvEscape).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'clouda-findings.csv';
  link.click();
  URL.revokeObjectURL(url);
};

const Findings = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedFinding, setSelectedFinding] = useState<Finding | null>(null);
  const { data: findings = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['findings'],
    queryFn: securityApi.getFindings,
  });

  const filteredFindings = useMemo(() => findings.filter((finding) => {
    const search = searchTerm.toLowerCase();
    const matchesSearch =
      finding.title.toLowerCase().includes(search) ||
      finding.asset.toLowerCase().includes(search) ||
      finding.id.toLowerCase().includes(search) ||
      finding.category.toLowerCase().includes(search) ||
      (finding.provider || '').toLowerCase().includes(search);
    const matchesSeverity = severityFilter === 'All' || finding.severity === severityFilter;
    const matchesStatus = statusFilter === 'All' || finding.status === statusFilter;
    return matchesSearch && matchesSeverity && matchesStatus;
  }), [findings, searchTerm, severityFilter, statusFilter]);

  return (
    <Layout>
      <div className="flex flex-col gap-4 md:flex-row md:justify-between md:items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white">Findings Center</h1>
          <p className="text-slate-400">Centralized, API-backed view of security risks detected across the platform</p>
        </div>
        <Button
          variant="outline"
          onClick={() => exportFindingsCsv(filteredFindings)}
          disabled={filteredFindings.length === 0}
          className="border-slate-800 text-slate-300 hover:bg-slate-800 rounded-xl"
        >
          <Download className="mr-2 h-4 w-4" /> Export CSV
        </Button>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-6 border-b border-slate-800 flex flex-col xl:flex-row gap-4 justify-between">
          <div className="relative w-full xl:max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
            <Input
              placeholder="Search findings, assets, providers, or IDs..."
              className="pl-10 bg-slate-950 border-slate-800 text-slate-200 rounded-xl focus:ring-cyan-500"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="h-10 rounded-xl bg-slate-950 border border-slate-800 px-3 text-sm text-slate-300"
            >
              <option value="All">All severities</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 rounded-xl bg-slate-950 border border-slate-800 px-3 text-sm text-slate-300"
            >
              <option value="All">All statuses</option>
              <option value="Open">Open</option>
              <option value="In Progress">In Progress</option>
              <option value="Resolved">Resolved</option>
            </select>
            <Button variant="outline" onClick={() => refetch()} className="border-slate-800 text-slate-300 hover:bg-slate-800 rounded-xl">
              Refresh
            </Button>
          </div>
        </div>

        {isLoading && (
          <div className="p-8 flex items-center gap-3 text-slate-300">
            <Loader2 className="animate-spin text-cyan-400" /> Loading findings from findings-service...
          </div>
        )}

        {isError && (
          <div className="m-6 bg-red-500/10 border border-red-500/20 rounded-2xl p-6 text-red-300 flex items-center gap-3">
            <AlertCircle />
            <span>{error instanceof Error ? error.message : 'Unable to load findings.'}</span>
          </div>
        )}

        {!isLoading && !isError && (
          <Table>
            <TableHeader className="bg-slate-950/50">
              <TableRow className="border-slate-800 hover:bg-transparent">
                <TableHead className="text-slate-400 font-bold">Finding</TableHead>
                <TableHead className="text-slate-400 font-bold">Severity</TableHead>
                <TableHead className="text-slate-400 font-bold">Category</TableHead>
                <TableHead className="text-slate-400 font-bold">Asset</TableHead>
                <TableHead className="text-slate-400 font-bold">Status</TableHead>
                <TableHead className="text-right text-slate-400 font-bold">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredFindings.length === 0 && (
                <TableRow className="border-slate-800 hover:bg-transparent">
                  <TableCell colSpan={6} className="py-10 text-center text-slate-500">
                    No findings match the current filters.
                  </TableCell>
                </TableRow>
              )}
              {filteredFindings.map((finding) => (
                <TableRow key={finding.id} className="border-slate-800 hover:bg-slate-800/30 transition-colors">
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="text-white font-medium">{finding.title}</span>
                      <span className="text-slate-500 text-xs">{finding.id}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className={cn(
                      'px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider',
                      finding.severity === 'Critical' ? 'bg-red-500/10 text-red-500' :
                      finding.severity === 'High' ? 'bg-orange-500/10 text-orange-500' :
                      finding.severity === 'Low' ? 'bg-green-500/10 text-green-500' :
                      'bg-yellow-500/10 text-yellow-500'
                    )}>
                      {finding.severity}
                    </span>
                  </TableCell>
                  <TableCell className="text-slate-300">{finding.category}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-300">{finding.asset}</span>
                      <span className="text-[10px] text-slate-500 bg-slate-800 px-1.5 py-0.5 rounded">
                        {finding.provider || finding.category}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className={cn(
                      'text-xs font-medium',
                      finding.status === 'Open' ? 'text-red-400' :
                      finding.status === 'In Progress' ? 'text-cyan-400' :
                      'text-green-400'
                    )}>
                      {finding.status}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" onClick={() => setSelectedFinding(finding)} className="text-slate-500 hover:text-cyan-400" title="View finding details">
                      <ExternalLink size={18} />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
      <Dialog open={Boolean(selectedFinding)} onOpenChange={(open) => !open && setSelectedFinding(null)}>
        <DialogContent className="bg-slate-900 border-slate-800 text-white">
          <DialogHeader>
            <DialogTitle>{selectedFinding?.title}</DialogTitle>
            <DialogDescription className="text-slate-400">{selectedFinding?.id} • {selectedFinding?.category} • {selectedFinding?.provider || selectedFinding?.category}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3"><p className="text-slate-500 uppercase text-xs font-bold">Severity</p><p className="text-slate-200 mt-1">{selectedFinding?.severity}</p></div>
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3"><p className="text-slate-500 uppercase text-xs font-bold">Status</p><p className="text-slate-200 mt-1">{selectedFinding?.status}</p></div>
            </div>
            <div><p className="text-slate-500 uppercase text-xs font-bold mb-1">Asset</p><p className="text-slate-300">{selectedFinding?.asset}</p></div>
            <div><p className="text-slate-500 uppercase text-xs font-bold mb-1">Description</p><p className="text-slate-300">{selectedFinding?.description || 'No detailed description is available for this baseline finding.'}</p></div>
            <div><p className="text-slate-500 uppercase text-xs font-bold mb-1">Recommended action</p><p className="text-slate-300">{selectedFinding?.remediation || 'Review the affected asset and apply the relevant hardening control.'}</p></div>
          </div>
        </DialogContent>
      </Dialog>
    </Layout>
  );
};

export default Findings;
