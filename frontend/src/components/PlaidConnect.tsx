'use client';

import { useCallback, useState } from 'react';
import { usePlaidLink } from 'react-plaid-link';
import { api } from '@/lib/api';
import { Plus, Loader2 } from 'lucide-react';

interface Props {
  onSuccess?: () => void;
}

export function PlaidConnectButton({ onSuccess }: Props) {
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchLinkToken = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.createLinkToken();
      setLinkToken(data.link_token);
    } catch (err) {
      console.error('Failed to create link token:', err);
      alert('Could not connect to Plaid. Check your API keys.');
    } finally {
      setLoading(false);
    }
  }, []);

  const { open, ready } = usePlaidLink({
    token: linkToken,
    onSuccess: async (public_token) => {
      setLoading(true);
      try {
        await api.exchangeToken(public_token);
        await api.syncTransactions();
        onSuccess?.();
      } catch (err) {
        console.error('Exchange/sync failed:', err);
      } finally {
        setLoading(false);
        setLinkToken(null);
      }
    },
    onExit: () => setLinkToken(null),
  });

  const handleClick = async () => {
    if (linkToken && ready) {
      open();
    } else {
      await fetchLinkToken();
    }
  };

  // Auto-open once we have a token
  if (linkToken && ready) {
    open();
  }

  return (
    <button
      onClick={handleClick}
      disabled={loading}
      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 
                 text-white text-sm font-medium transition-colors disabled:opacity-50"
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : (
        <Plus className="w-4 h-4" />
      )}
      Connect Account
    </button>
  );
}
