import React from 'react';
import { useQuery } from '@tanstack/react-query';
import Layout from '@/components/layout/Layout';
import { RefreshCw, Cloud, Loader2, AlertCircle } from 'lucide-react';
import { securityApi } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

const CloudAccounts = () => {
  const { data: accounts = [], isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['cloud-accounts'],
    queryFn: securityApi.getAccounts,
  });

  return (
    <Layout>
      <div className="flex flex-col gap-4 md:flex-row md:justify-between md:items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white">Cloud & Lab Inventory</h1>
          <p className="text-slate-400">Cloud and infrastructure inventory monitored across the platform</p>
        </div>
        <Button
          onClick={() => refetch()}
          className="bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-bold rounded-xl px-6"
        >
          <RefreshCw className={cn('mr-2 h-4 w-4', isFetching && 'animate-spin')} /> Refresh Inventory
        </Button>
      </div>

      {isLoading && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 flex items-center gap-3 text-slate-300">
          <Loader2 className="animate-spin text-cyan-400" /> Loading inventory from accounts-service...
        </div>
      )}

      {isError && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-6 text-red-300 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertCircle />
            <span>{error instanceof Error ? error.message : 'Unable to load accounts.'}</span>
          </div>
          <Button variant="outline" onClick={() => refetch()} className="border-red-500/30 text-red-200 hover:bg-red-500/10">
            Retry
          </Button>
        </div>
      )}

      {!isLoading && !isError && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {accounts.map((account, i) => (
            <motion.div
              key={account.id}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.1 }}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-6 hover:border-cyan-500/50 transition-all group"
            >
              <div className="flex justify-between items-start mb-6">
                <div className="bg-slate-800 p-3 rounded-xl group-hover:bg-cyan-500/10 transition-colors">
                  <Cloud className="text-cyan-400" size={24} />
                </div>
                <span className="text-[10px] uppercase tracking-wider text-slate-500 bg-slate-800 px-2 py-1 rounded">
                  {account.provider}
                </span>
              </div>

              <h3 className="text-xl font-bold text-white mb-1">{account.name}</h3>
              <p className="text-slate-400 text-sm mb-6">{account.assets} assets tracked by accounts-service</p>

              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 text-sm">Status</span>
                  <span className={cn(
                    'px-2 py-1 rounded-md text-xs font-bold uppercase tracking-wider',
                    account.status === 'Connected' ? 'bg-green-500/10 text-green-500' :
                    account.status === 'Monitoring' ? 'bg-yellow-500/10 text-yellow-500' :
                    'bg-red-500/10 text-red-500'
                  )}>
                    {account.status}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-500 text-sm">Risk Score</span>
                  <div className="flex items-center gap-2">
                    <div className="w-24 bg-slate-800 h-1.5 rounded-full overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full',
                          account.riskScore < 30 ? 'bg-green-500' : account.riskScore < 60 ? 'bg-yellow-500' : 'bg-red-500'
                        )}
                        style={{ width: `${account.riskScore}%` }}
                      />
                    </div>
                    <span className="text-white font-bold text-sm">{account.riskScore}</span>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </Layout>
  );
};

export default CloudAccounts;
