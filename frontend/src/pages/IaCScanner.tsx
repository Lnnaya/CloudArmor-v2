import React, { useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Layout from '@/components/layout/Layout';
import { Upload, FileCode, AlertCircle, Loader2, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { motion, AnimatePresence } from 'framer-motion';
import { showError, showSuccess } from '@/utils/toast';
import { cn } from '@/lib/utils';
import { securityApi, ScanFinding, ScanResponse } from '@/lib/api';

const IaCScanner = () => {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState('');
  const [fileContent, setFileContent] = useState('');
  const [results, setResults] = useState<ScanFinding[] | null>(null);
  const [lastSummary, setLastSummary] = useState('');

  const scanMutation = useMutation({
    mutationFn: () => securityApi.runScan('iac', { fileName, content: fileContent }),
    onSuccess: async (scan: ScanResponse) => {
      setResults(scan.findings || []);
      setLastSummary(`${scan.summary?.detected ?? 0} issue(s) detected in ${fileName}`);
      await queryClient.invalidateQueries({ queryKey: ['findings'] });
      if ((scan.findings || []).length > 0) showSuccess(`IaC scan completed. ${scan.findings?.length || 0} finding(s) created.`);
      else showSuccess('IaC scan completed. No matching baseline issue found.');
    },
    onError: (error) => showError(error instanceof Error ? error.message : 'IaC scan failed'),
  });

  const isScanning = scanMutation.isPending;
  const canScan = useMemo(() => fileName.trim().length > 0 && fileContent.trim().length > 0, [fileName, fileContent]);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const maxSizeBytes = 512 * 1024;
    if (file.size > maxSizeBytes) {
      showError('The file is too large for this baseline scanner. Please use a file under 512 KB.');
      return;
    }
    try {
      const content = await file.text();
      setFileName(file.name);
      setFileContent(content);
      setResults(null);
      setLastSummary('');
      showSuccess(`${file.name} loaded for analysis.`);
    } catch {
      showError('Unable to read the selected file.');
    }
  };

  return (
    <Layout>
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white">IaC Security Scanner</h1>
        <p className="text-slate-400">Scan Terraform and Kubernetes manifest files for baseline misconfigurations</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-1">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center">
            <div className="w-16 h-16 bg-cyan-500/10 rounded-2xl flex items-center justify-center mx-auto mb-6"><Upload className="text-cyan-400" size={32} /></div>
            <h3 className="text-xl font-bold text-white mb-2">Upload IaC File</h3>
            <p className="text-slate-400 text-sm mb-8">Upload a Terraform or Kubernetes manifest to analyze it and record any detected findings through the backend services.</p>
            <input ref={fileInputRef} type="file" accept=".tf,.tfvars,.yaml,.yml,.json,.txt" onChange={handleFileChange} className="hidden" />
            <button type="button" onClick={() => fileInputRef.current?.click()} className="w-full border-2 border-dashed border-slate-800 rounded-2xl p-10 mb-6 hover:border-cyan-500/50 transition-colors cursor-pointer group text-center">
              <FileCode className="mx-auto text-slate-600 group-hover:text-cyan-400 mb-4" size={48} />
              <span className="text-slate-400 text-sm block">{fileName || 'Choose main.tf, deployment.yaml, etc.'}</span>
              {fileName && <span className="text-cyan-400 text-xs mt-2 flex items-center justify-center gap-1"><CheckCircle2 size={14} /> File loaded</span>}
            </button>
            <Button onClick={() => scanMutation.mutate()} disabled={isScanning || !canScan} className="w-full bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-bold rounded-xl h-12">
              {isScanning ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Scanning...</> : 'Start Security Scan'}
            </Button>
            {!canScan && <p className="text-slate-500 text-xs mt-3">Select a Terraform or Kubernetes manifest file to start the analysis.</p>}
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 min-h-[500px]">
            <h3 className="text-lg font-bold text-white mb-2">Scan Results</h3>
            {lastSummary && <p className="text-slate-500 text-sm mb-6">{lastSummary}</p>}
            <AnimatePresence mode="wait">
              {!results && !isScanning && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center justify-center h-full text-slate-500 pt-24"><AlertCircle size={48} className="mb-4 opacity-20" /><p>No scan results yet. Upload an IaC file to run the baseline checks.</p></motion.div>}
              {isScanning && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center justify-center h-full pt-24"><div className="relative w-24 h-24 mb-6"><div className="absolute inset-0 border-4 border-cyan-500/20 rounded-full" /><div className="absolute inset-0 border-4 border-cyan-500 rounded-full border-t-transparent animate-spin" /></div><p className="text-cyan-400 font-medium animate-pulse">Running baseline analysis…</p></motion.div>}
              {results && !isScanning && results.length === 0 && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center justify-center h-full text-slate-500 pt-24"><CheckCircle2 size={48} className="mb-4 text-green-500" /><p>No issue matched the baseline IaC rules for this file.</p></motion.div>}
              {results && !isScanning && results.length > 0 && <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
                {results.map((finding) => <div key={finding.id} className="bg-slate-800/50 border border-slate-700 p-4 rounded-xl flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4"><div className={cn('w-2 h-14 rounded-full', finding.severity === 'Critical' ? 'bg-red-500' : finding.severity === 'High' ? 'bg-orange-500' : 'bg-yellow-500')} /><div><h4 className="text-white font-bold">{finding.title}</h4><p className="text-slate-400 text-sm">{finding.file || fileName} • Line {finding.line || 'N/A'} • {finding.id}</p>{finding.remediation && <p className="text-slate-500 text-xs mt-1">Remediation: {finding.remediation}</p>}</div></div>
                  <span className={cn('px-3 py-1 rounded-full text-xs font-bold uppercase whitespace-nowrap', finding.severity === 'Critical' ? 'text-red-500 bg-red-500/10' : finding.severity === 'High' ? 'text-orange-500 bg-orange-500/10' : 'text-yellow-500 bg-yellow-500/10')}>{finding.severity}</span>
                </div>)}
              </motion.div>}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default IaCScanner;
