import { useEffect, useState } from 'react';
import { Lock, X } from 'lucide-react';
import { fetchWithCsrf, setCsrfToken } from '../utils/csrf';

interface AdminPasswordModalProps {
  open: boolean;
  onClose: () => void;
  onVerified: (token: string) => void;
}

export function AdminPasswordModal({
  open,
  onClose,
  onVerified,
}: AdminPasswordModalProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setError(null);
        setPassword('');
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!password.trim()) {
      setError('Please enter the admin password.');
      return;
    }

    setChecking(true);
    try {
      const res = await fetchWithCsrf('/api/admin/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: password.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || typeof data.token !== 'string') {
        if (res.status === 401) {
          setError(data.error || 'Incorrect admin password.');
        } else if (res.status === 429) {
          setError(data.error || 'Too many attempts. Please wait before trying again.');
        } else if (res.status >= 500) {
          setError(data.error || 'Server error. Please try again later.');
        } else {
          setError(data.error || 'Incorrect admin password.');
        }
        return;
      }
      if (typeof data.csrfToken === 'string') {
        setCsrfToken(data.csrfToken);
      }
      setPassword('');
      onVerified(data.token);
    } catch (err) {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setChecking(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Admin Access"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setError(null);
          setPassword('');
          onClose();
        }
      }}
    >
      <div className="w-full max-w-sm rounded-xl border border-[#E5E3DC] bg-[#FAFAF8] p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1F4E3D] text-white">
              <Lock className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-[#161614]">
                Admin Access
              </h2>
              <p className="text-xs text-[#52514B]">
                Manage dishes, prices &amp; photos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setPassword('');
              onClose();
            }}
            aria-label="Close admin login"
            className="rounded-lg p-1 text-[#52514B] hover:bg-[#EFECE6] hover:text-[#161614] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="admin-password-input"
              className="block text-xs font-medium text-[#46453F]"
            >
              Admin Password
            </label>
            <input
              id="admin-password-input"
              type="password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="mt-1.5 w-full rounded-lg border border-[#D4D1C7] bg-white px-3.5 py-2.5 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setPassword('');
                onClose();
              }}
              className="rounded-lg border border-[#D4D1C7] bg-white px-4 py-2 text-xs font-medium text-[#161614] hover:bg-[#EFECE6] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={checking}
              className="rounded-lg bg-[#1F4E3D] px-4 py-2 text-xs font-medium text-white hover:bg-[#173B2E] disabled:opacity-60 cursor-pointer"
            >
              {checking ? 'Checking...' : 'Unlock Admin'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
