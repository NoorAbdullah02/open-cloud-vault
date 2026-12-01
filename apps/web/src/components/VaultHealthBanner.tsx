'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface VaultHealth {
  status: 'ok' | 'degraded' | 'unconfigured';
  message: string | null;
}

export default function VaultHealthBanner() {
  const [health, setHealth] = useState<VaultHealth | null>(null);

  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      try {
        const result = await apiFetch<VaultHealth>('/drive/health');
        if (!cancelled) setHealth(result);
      } catch {
        // The drive request itself already reports an unreachable API.
      }
    };

    check();
    const interval = setInterval(check, 60000);
    const onFocus = () => check();
    window.addEventListener('focus', onFocus);

    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  if (!health || health.status === 'ok') return null;

  return (
    <div className="flex items-start gap-3 px-4 py-3 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-200">
      <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
      <div className="min-w-0 text-xs leading-relaxed">
        <p className="font-semibold">
          {health.status === 'unconfigured' ? 'Vault not configured' : 'Vault unavailable'}
        </p>
        <p className="text-rose-600/90 dark:text-rose-300/90">{health.message}</p>
      </div>
    </div>
  );
}
