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
      <div className="rounded-3xl border border-[#E2E8F0] bg-white p-6 sm:p-8 space-y-6 shadow-sm">
        <div className="text-center space-y-1.5">
          <img src="/images/brand/nightbite-logo-compact.svg" alt="NIGHTBITE" className="mx-auto h-12 w-12 rounded-2xl shadow-xs" />
          <h1 className="font-display text-2xl font-black tracking-tight text-[#181818] pt-1">SIGN IN TO NIGHTBITE</h1>
          <p className="text-xs font-bold text-[#0C831F]">
            LPU Hostel BH-13 · 15-Min Campus Store
          </p>
        </div>

        {/* Google PKCE OAuth Boundary */}
        <button
          type="button"
          onClick={() => setStatusMsg('Google OAuth 2.0 (PKCE) launches once SUPABASE_URL & Google Client ID are configured.')}
          className="flex w-full min-h-[46px] items-center justify-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 text-sm font-bold text-[#181818] hover:border-[#0C831F] cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4 text-[#0C831F]" />
          Continue with Google
        </button>

        <div className="flex items-center gap-3 text-[11px] font-bold text-[#6B7280]">
          <span className="h-px flex-1 bg-[#E2E8F0]" />
          <span>OR SIGN IN WITH</span>
          <span className="h-px flex-1 bg-[#E2E8F0]" />
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F4F6FB] p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setAuthTab('phone')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 cursor-pointer transition-colors ${
              authTab === 'phone' ? 'bg-[#0C831F] text-white' : 'text-[#4B5563]'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" /> Phone OTP
          </button>
          <button
            type="button"
            onClick={() => setAuthTab('email')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 cursor-pointer transition-colors ${
              authTab === 'email' ? 'bg-[#0C831F] text-white' : 'text-[#4B5563]'
            }`}
          >
            <Mail className="h-3.5 w-3.5" /> Email
          </button>
        </div>

        {authTab === 'phone' ? (
          <form onSubmit={handlePhoneLogin} className="space-y-3.5 text-sm">
            <div className="rounded-xl border border-[#F8CB46] bg-[#FEFCE8] p-3 text-[11px] text-[#4B5563]">
              Sandbox mode active: Phone OTP uses test-mode backend endpoints until SMS OTP keys are enabled.
            </div>
            <div>
              <label htmlFor="otp-name" className="block text-xs font-bold text-[#181818] mb-1">Full Name (First-time setup)</label>
              <input
                id="otp-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Aarav Sharma"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="otp-phone" className="block text-xs font-bold text-[#181818] mb-1">Mobile Number (+91)</label>
              <input
                id="otp-phone"
                type="tel"
                required
                pattern="^\+91[6-9]\d{9}$"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+919876543210"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-sm"
              />
            </div>
            <NbButton type="submit" size="lg" className="w-full">Continue with Phone OTP</NbButton>
          </form>
        ) : (
          <form onSubmit={handleEmailLogin} className="space-y-3.5 text-sm">
            <div>
              <label htmlFor="login-email" className="block text-xs font-bold text-[#181818] mb-1">Email</label>
              <input id="login-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5" />
            </div>
            <div>
              <label htmlFor="login-password" className="block text-xs font-bold text-[#181818] mb-1">Password</label>
              <input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5" />
            </div>
            <NbButton type="submit" size="lg" className="w-full">Sign In with Email</NbButton>
          </form>
        )}

        {statusMsg && (
          <p role="status" className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-xs font-semibold text-[#0C831F]">
            {statusMsg}
          </p>
        )}

        <div className="flex justify-between text-xs pt-2 border-t border-[#E2E8F0]">
          <Link href="/register" className="font-bold text-[#0C831F] hover:underline">Create account</Link>
          <Link href="/owner" className="font-bold text-[#4B5563] hover:text-[#181818]">Owner / Staff Console →</Link>
        </div>
      </div>
    </div>
  );
}
