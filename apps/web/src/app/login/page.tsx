'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ShieldCheck, Smartphone, Mail } from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';

export default function LoginPage() {
  const [authTab, setAuthTab] = useState<'phone' | 'email'>('phone');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('+91');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handlePhoneLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('Sandbox Phone OTP session initiated. Connect Supabase Auth / OTP provider in .env for live verification.');
  };

  const handleEmailLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('Email sign-in payload validated. Configure SUPABASE_URL & SUPABASE_ANON_KEY for live PKCE sessions.');
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-3xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-1">
          <img src="/images/brand/nightbite-logo-compact.svg" alt="NIGHTBITE" className="mx-auto h-11 w-11 rounded-xl" />
          <h1 className="font-display text-2xl font-extrabold tracking-tight pt-1">SIGN IN TO NIGHTBITE</h1>
          <p className="text-xs font-semibold text-[var(--nb-text-muted)]">
            LPU Hostel BH-13 · Quick Student Access
          </p>
        </div>

        {/* Google PKCE OAuth Boundary */}
        <button
          type="button"
          onClick={() => setStatusMsg('Google OAuth 2.0 (PKCE) launches once SUPABASE_URL & Google Client ID are configured.')}
          className="flex w-full min-h-[46px] items-center justify-center gap-2.5 rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] px-4 text-sm font-bold hover:border-[var(--nb-primary)] cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4 text-[var(--nb-primary)]" />
          Continue with Google
        </button>

        <div className="flex items-center gap-3 text-[11px] font-bold text-[var(--nb-text-muted)]">
          <span className="h-px flex-1 bg-[var(--nb-border)]" />
          <span>OR SIGN IN WITH</span>
          <span className="h-px flex-1 bg-[var(--nb-border)]" />
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setAuthTab('phone')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 cursor-pointer ${
              authTab === 'phone' ? 'bg-[var(--nb-primary)] text-[var(--nb-on-primary)]' : 'text-[var(--nb-text-secondary)]'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" /> Phone OTP
          </button>
          <button
            type="button"
            onClick={() => setAuthTab('email')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 cursor-pointer ${
              authTab === 'email' ? 'bg-[var(--nb-primary)] text-[var(--nb-on-primary)]' : 'text-[var(--nb-text-secondary)]'
            }`}
          >
            <Mail className="h-3.5 w-3.5" /> Email
          </button>
        </div>

        {authTab === 'phone' ? (
          <form onSubmit={handlePhoneLogin} className="space-y-3.5 text-sm">
            <div className="rounded-xl border border-[var(--nb-warning)]/60 bg-[var(--nb-bg)] p-3 text-[11px] text-[var(--nb-text-secondary)]">
              Sandbox mode active: Phone OTP uses test-mode backend session endpoints until SMS OTP keys are enabled.
            </div>
            <div>
              <label htmlFor="otp-name" className="block text-xs font-bold mb-1">Full Name (for first-time setup)</label>
              <input
                id="otp-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Aarav Sharma"
                className="w-full rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="otp-phone" className="block text-xs font-bold mb-1">Phone Number (+91)</label>
              <input
                id="otp-phone"
                type="tel"
                required
                pattern="^\+91[6-9]\d{9}$"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+919876543210"
                className="w-full rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] px-3 py-2.5 text-sm"
              />
            </div>
            <NbButton type="submit" size="lg" className="w-full">Continue with Phone OTP</NbButton>
          </form>
        ) : (
          <form onSubmit={handleEmailLogin} className="space-y-3.5 text-sm">
            <div>
              <label htmlFor="login-email" className="block text-xs font-bold mb-1">Email</label>
              <input id="login-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] px-3 py-2.5" />
            </div>
            <div>
              <label htmlFor="login-password" className="block text-xs font-bold mb-1">Password</label>
              <input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] px-3 py-2.5" />
            </div>
            <NbButton type="submit" size="lg" className="w-full">Sign In with Email</NbButton>
          </form>
        )}

        {statusMsg && (
          <p role="status" className="rounded-xl bg-[var(--nb-bg)] p-3 text-xs text-[var(--nb-text-secondary)]">
            {statusMsg}
          </p>
        )}

        <div className="flex justify-between text-xs pt-2 border-t border-[var(--nb-border)]">
          <Link href="/forgot-password" className="text-[var(--nb-primary-link)] hover:underline">Forgot password?</Link>
          <Link href="/register" className="text-[var(--nb-primary-link)] hover:underline">Create account</Link>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 text-center text-xs">
          <Link href="/dashboard" className="rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] py-2 font-bold hover:border-[var(--nb-primary)]">
            Customer Dashboard
          </Link>
          <Link href="/owner" className="rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] py-2 font-bold hover:border-[var(--nb-primary)]">
            Owner Console (MFA)
          </Link>
        </div>
      </div>
    </div>
  );
}
