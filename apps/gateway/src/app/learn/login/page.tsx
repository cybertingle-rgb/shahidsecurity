'use client';

import { Suspense, useState, type FormEvent } from 'react';
import { useRouter } from '@/learn-core/_compat/navigation-client';
import { useSearchParams } from 'next/navigation';
import Link from '@/learn-core/_compat/link';
import Image from 'next/image';
import EduBackground from '@/learn-core/components/EduBackground';
import SocialRail from '@/learn-core/components/SocialRail';
import AuthCard from '@/learn-core/components/AuthCard';
import GoogleButton, { googleOAuthErrorMessage } from '@/learn-core/components/GoogleButton';
import { BASE_PATH } from '@/learn-core/lib/basePath';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const oauthError = googleOAuthErrorMessage(searchParams.get('error'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`${BASE_PATH}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Something went wrong.');
        return;
      }
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error — could not reach the server.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard title="Log in">
      <div className="space-y-4">
        {(error || oauthError) && <p className="text-sm text-danger">{error ?? oauthError}</p>}
        <GoogleButton />
        <div className="flex items-center gap-3 text-xs text-text-muted">
          <span className="h-px flex-1 bg-border" />
          or
          <span className="h-px flex-1 bg-border" />
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="text-sm text-text-muted" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md border border-border bg-bg-elevated/60 px-3 py-2 backdrop-blur-sm focus:border-neon focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm text-text-muted" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-md border border-border bg-bg-elevated/60 px-3 py-2 backdrop-blur-sm focus:border-neon focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-neon px-4 py-2 font-medium text-bg shadow-[0_0_20px_-4px_var(--color-neon)] transition hover:shadow-[0_0_28px_-2px_var(--color-neon)] disabled:opacity-60"
          >
            {submitting ? 'Logging in…' : 'Log in'}
          </button>
          <p className="text-sm text-text-muted">
            No account?{' '}
            <Link href="/register" className="text-neon">
              Register
            </Link>
          </p>
          <p className="text-sm text-text-muted">
            <Link href="/forgot-password" className="text-neon">
              Forgot password?
            </Link>
          </p>
        </form>
      </div>
    </AuthCard>
  );
}

export default function LoginPage() {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center gap-6 px-6 text-text lg:pl-28">
      <EduBackground />
      <SocialRail />
      <Link href="/" className="relative z-10">
        <Image
          src={`${BASE_PATH}/logo.png`}
          alt="Shahid Security"
          width={150}
          height={150}
          className="drop-shadow-[0_0_24px_rgba(0,191,99,0.45)]"
          priority
        />
      </Link>
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
