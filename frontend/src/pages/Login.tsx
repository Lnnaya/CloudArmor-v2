"use client";

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Mail, Loader2, Shield } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { motion } from 'framer-motion';
import { authApi } from '@/lib/api';
import { showError, showSuccess } from '@/utils/toast';

const Login = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const { token, user } = await authApi.login({ email, password });
      localStorage.setItem('cloud_armor_token', token);
      localStorage.setItem('user_role', user.role);
      localStorage.setItem('user_email', user.email);
      showSuccess(`Welcome back, ${user.role}!`);
      navigate('/');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Login failed';
      showError(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center mb-4">
            {!logoError ? (
              <img 
                src="/logo-white.svg" 
                alt="ANCS Logo" 
                className="h-24 w-auto object-contain"
                onError={() => setLogoError(true)}
              />
            ) : (
              <div className="w-20 h-20 bg-cyan-500/10 rounded-3xl flex items-center justify-center border border-cyan-500/20">
                <Shield className="text-cyan-400" size={40} />
              </div>
            )}
          </div>
          <h1 className="text-3xl font-bold text-white">CloudArmor</h1>
          <p className="text-slate-400 mt-2 uppercase tracking-widest text-xs font-bold">Agence Nationale de la Cybersécurité</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-8 rounded-3xl shadow-2xl">
          <form onSubmit={handleLogin} className="space-y-6">
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300 ml-1">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
                <Input 
                  type="email" 
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-10 bg-slate-950 border-slate-800 text-white rounded-xl h-12 focus:ring-cyan-500"
                  placeholder="name@ancs.gov.tn"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300 ml-1">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
                <Input 
                  type="password" 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10 bg-slate-950 border-slate-800 text-white rounded-xl h-12 focus:ring-cyan-500"
                  placeholder="••••••••"
                  required
                />
              </div>
            </div>

            <Button 
              type="submit" 
              disabled={isLoading}
              className="w-full bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-bold rounded-xl h-12 text-lg transition-all"
            >
              {isLoading ? <Loader2 className="animate-spin" /> : 'Sign In'}
            </Button>
          </form>

          <div className="mt-8 pt-6 border-t border-slate-800 text-center space-y-2">
            <p className="text-slate-500 text-sm">
              Secure Access Gateway • ANCS Internal
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default Login;
