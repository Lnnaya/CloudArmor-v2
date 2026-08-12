"use client";

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Layout from '@/components/layout/Layout';
import { Box, ShieldCheck, ShieldAlert, Search, Loader2, AlertCircle, RefreshCw } from 'lucide-react';
import { securityApi, ContainerImage } from '@/lib/api';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { showError, showSuccess } from '@/utils/toast';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

const statusClass = (status: string) => {
  if (status === 'Passing') return 'bg-green-500/10 text-green-500';
  if (status === 'Warning') return 'bg-yellow-500/10 text-yellow-500';
  return 'bg-red-500/10 text-red-500';
};

const ContainerSecurity = () => {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedImage, setSelectedImage] = useState<ContainerImage | null>(null);
  const { data: images = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['container-images'],
    queryFn: securityApi.getContainerImages,
  });

  const scanMutation = useMutation({
    mutationFn: () => securityApi.runScan('container'),
    onSuccess: async (scan) => {
      await queryClient.invalidateQueries({ queryKey: ['findings'] });
      showSuccess(`Container scan completed. ${scan.summary?.detected ?? 0} finding(s) created.`);
    },
    onError: (scanError) => {
      showError(scanError instanceof Error ? scanError.message : 'Container scan failed');
    },
  });

  const filteredImages = useMemo(() => images.filter((img) => {
    const search = searchTerm.toLowerCase();
    return img.name.toLowerCase().includes(search) || img.tag.toLowerCase().includes(search) || img.status.toLowerCase().includes(search);
  }), [images, searchTerm]);

  return (
    <Layout>
      <div className="flex flex-col gap-4 md:flex-row md:justify-between md:items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white">Container Security</h1>
          <p className="text-slate-400">Container image vulnerability evidence and scan history</p>
        </div>
        <Button
          onClick={() => scanMutation.mutate()}
          disabled={scanMutation.isPending}
          className="bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-bold rounded-xl px-6"
        >
          <RefreshCw className={cn('mr-2 h-4 w-4', scanMutation.isPending && 'animate-spin')} />
          {scanMutation.isPending ? 'Scanning...' : 'Run Container Scan'}
        </Button>
      </div>

      <div className="flex flex-col md:flex-row gap-4 mb-8">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
          <Input
            placeholder="Search images, tags, or scan status..."
            className="pl-10 bg-slate-900 border-slate-800 text-white rounded-xl"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <Button variant="outline" onClick={() => refetch()} className="border-slate-800 text-slate-300 hover:bg-slate-800 rounded-xl">
          Refresh
        </Button>
      </div>

      {isLoading && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 flex items-center gap-3 text-slate-300">
          <Loader2 className="animate-spin text-cyan-400" /> Loading container image evidence from findings-service...
        </div>
      )}

      {isError && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-6 text-red-300 flex items-center gap-3">
          <AlertCircle />
          <span>{error instanceof Error ? error.message : 'Unable to load container images.'}</span>
        </div>
      )}

      {!isLoading && !isError && (
        <div className="grid grid-cols-1 gap-6">
          {filteredImages.length === 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-slate-500">
              No container image matches the current search.
            </div>
          )}
          {filteredImages.map((img) => (
            <div key={img.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col md:flex-row items-center gap-8">
              <div className="bg-slate-800 p-4 rounded-2xl">
                <Box className="text-cyan-400" size={32} />
              </div>

              <div className="flex-1">
                <div className="flex items-center gap-3 mb-1">
                  <h3 className="text-xl font-bold text-white">{img.name}</h3>
                  <span className="text-slate-500 text-sm bg-slate-800 px-2 py-0.5 rounded">{img.tag}</span>
                </div>
                <p className="text-slate-400 text-sm">Scan evidence stored in the findings service</p>
              </div>

              <div className="flex gap-6">
                <div className="text-center">
                  <span className="block text-red-500 font-bold text-xl">{img.critical}</span>
                  <span className="text-slate-500 text-[10px] uppercase font-bold">Critical</span>
                </div>
                <div className="text-center">
                  <span className="block text-orange-500 font-bold text-xl">{img.high}</span>
                  <span className="text-slate-500 text-[10px] uppercase font-bold">High</span>
                </div>
                <div className="text-center">
                  <span className="block text-yellow-500 font-bold text-xl">{img.medium}</span>
                  <span className="text-slate-500 text-[10px] uppercase font-bold">Medium</span>
                </div>
              </div>

              <div className="flex items-center gap-4 min-w-[180px] justify-end">
                <div className={cn('flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase', statusClass(img.status))}>
                  {img.status === 'Passing' ? <ShieldCheck size={14} /> : <ShieldAlert size={14} />}
                  {img.status}
                </div>
                <Button variant="ghost" onClick={() => setSelectedImage(img)} className="text-cyan-400 hover:text-cyan-300">View Report</Button>
              </div>
            </div>
          ))}
        </div>
      )}
      <Dialog open={Boolean(selectedImage)} onOpenChange={(open) => !open && setSelectedImage(null)}>
        <DialogContent className="bg-slate-900 border-slate-800 text-white">
          <DialogHeader>
            <DialogTitle>{selectedImage?.name}:{selectedImage?.tag}</DialogTitle>
            <DialogDescription className="text-slate-400">Container image vulnerability report from findings-service</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-3 gap-4 text-center">
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4"><span className="text-2xl font-bold text-red-500">{selectedImage?.critical}</span><p className="text-slate-500 text-xs uppercase font-bold mt-1">Critical</p></div>
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4"><span className="text-2xl font-bold text-orange-500">{selectedImage?.high}</span><p className="text-slate-500 text-xs uppercase font-bold mt-1">High</p></div>
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4"><span className="text-2xl font-bold text-yellow-500">{selectedImage?.medium}</span><p className="text-slate-500 text-xs uppercase font-bold mt-1">Medium</p></div>
          </div>
          <div className="space-y-3 text-sm text-slate-300">
            <p><span className="text-slate-500">Status:</span> {selectedImage?.status}</p>
            <p><span className="text-slate-500">Recommended action:</span> rebuild the image from an updated base image, patch vulnerable packages, then run the scan again before deployment.</p>
          </div>
        </DialogContent>
      </Dialog>
    </Layout>
  );
};

export default ContainerSecurity;
