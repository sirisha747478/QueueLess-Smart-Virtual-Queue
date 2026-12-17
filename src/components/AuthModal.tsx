
import { useEffect, useState, type FormEvent } from 'react';
import type { UserDTO } from '../../shared/types';
import { ApiError, apiRequest } from '../lib/api';
import { ModalFrame } from './ConfirmDialog';

export type AuthModalTab = 'login' | 'register' | 'admin-setup';

interface AuthModalProps {
  open: boolean;
  initialTab: AuthModalTab;
  adminClaimed: boolean;
  adminManagedByEnv: boolean;
  contextHint?: string | null;
  onClose: () => void;
  onAuthenticated: (token: string, user: UserDTO) => void;
}

export function AuthModal({
  open,
  initialTab,
  adminClaimed,
  adminManagedByEnv,
  contextHint,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const showAdminSetup = !adminClaimed && !adminManagedByEnv;

  const [tab, setTab] = useState<AuthModalTab>(initialTab);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;

    setTab(initialTab === 'admin-setup' && !showAdminSetup ? 'login' : initialTab);
    setError(null);
    setPassword('');
  }, [open, initialTab, showAdminSetup]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      setError('Enter your email address.');
      return;
    }

    if (
      (tab === 'register' || tab === 'admin-setup') &&
      fullName.trim().length < 2
    ) {
      setError('Enter your full name (at least 2 characters).');
      return;
    }

    if (
      (tab === 'register' || tab === 'admin-setup') &&
      password.length < 8
    ) {
      setError('Choose a password with at least 8 characters.');
      return;
    }

    setBusy(true);

    try {
      let result: { token: string; user: UserDTO };

      if (tab === 'login') {
        result = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: { email: trimmedEmail, password },
        });
      } else if (tab === 'register') {
        result = await apiRequest('/api/auth/register', {
          method: 'POST',
          body: {
            fullName: fullName.trim(),
            email: trimmedEmail,
            phone: phone.trim() || null,
            password,
          },
        });
      } else {
        result = await apiRequest('/api/auth/bootstrap-admin', {
          method: 'POST',
          body: {
            fullName: fullName.trim(),
            email: trimmedEmail,
            password,
          },
        });
      }

      onAuthenticated(result.token, result.user);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Authentication failed. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  const title =
    tab === 'login'
      ? 'Sign in to QueueLess'
      : tab === 'register'
        ? 'Create a customer account'
        : 'Initialize administrator account';

  const description =
    contextHint && tab !== 'admin-setup'
      ? contextHint
      : tab === 'login'
        ? 'Customers, counter staff, and administrators sign in with the same portal.'
        : tab === 'register'
          ? 'Join virtual queues remotely, track your live position, and view visit history.'
          : 'First-run setup. Choose credentials for the primary administrator. This locks automatically once completed.';

  return (
    <ModalFrame
      open={open}
      title={title}
      description={description}
      onClose={onClose}
      maxWidthClass="max-w-md"
    >
      <div className="mb-5 flex items-center gap-1 rounded-md bg-[#F1F5F9] p-1">
        <button
          type="button"
          onClick={() => {
            setTab('login');
            setError(null);
          }}
          className={`flex-1 rounded px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${
            tab === 'login'
              ? 'bg-white text-[#0F172A] shadow-xs'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          Sign in
        </button>

        <button
          type="button"
          onClick={() => {
            setTab('register');
            setError(null);
          }}
          className={`flex-1 rounded px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${
            tab === 'register'
              ? 'bg-white text-[#0F172A] shadow-xs'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          Register
        </button>

        {showAdminSetup && (
          <button
            type="button"
            onClick={() => {
              setTab('admin-setup');
              setError(null);
            }}
            className={`flex-1 rounded px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${
              tab === 'admin-setup'
                ? 'bg-white text-[#0F172A] shadow-xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            Admin setup
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {(tab === 'register' || tab === 'admin-setup') && (
          <div>
            <label
              htmlFor="auth-fullname"
              className="block text-sm font-semibold text-[#0F172A]"
            >
              Full name
            </label>

            <input
              id="auth-fullname"
              type="text"
              autoComplete="name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={tab === 'admin-setup' ? 'Jordan Patel' : 'Alex Morgan'}
              className="mt-1.5 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F4C5C] focus:outline-none"
            />
          </div>
        )}

        <div>
          <label
            htmlFor="auth-email"
            className="block text-sm font-semibold text-[#0F172A]"
          >
            Email address
          </label>

          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@organization.org"
            className="mt-1.5 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F4C5C] focus:outline-none"
          />
        </div>

        {tab === 'register' && (
          <div>
            <label
              htmlFor="auth-phone"
              className="block text-sm font-semibold text-[#0F172A]"
            >
              Phone number{' '}
              <span className="font-normal text-[#64748B]">(optional)</span>
            </label>

            <input
              id="auth-phone"
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1 555 014 2200"
              className="mt-1.5 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F4C5C] focus:outline-none"
            />
          </div>
        )}

        <div>
          <label
            htmlFor="auth-password"
            className="block text-sm font-semibold text-[#0F172A]"
          >
            Password
          </label>

          <input
            id="auth-password"
            type="password"
            autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={
              tab === 'login' ? 'Enter your password' : 'Minimum 8 characters'
            }
            className="mt-1.5 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F4C5C] focus:outline-none"
          />
        </div>

        {error && (
          <p className="text-sm font-medium text-[#B91C1C]" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="mt-1 h-10 w-full rounded-md bg-[#0F4C5C] px-4 text-sm font-semibold text-white hover:bg-[#0B3A47] disabled:opacity-50"
        >
          {busy
            ? 'Please wait...'
            : tab === 'login'
              ? 'Sign in'
              : tab === 'register'
                ? 'Create account'
                : 'Claim administrator access'}
        </button>

        {tab === 'login' && (
          <p className="pt-1 text-xs leading-relaxed text-[#64748B]">
            Counter staff accounts are provisioned by an administrator inside
            the Accounts console and routed directly to their assigned desk on
            sign-in.
          </p>
        )}
      </form>
    </ModalFrame>
  );
}
