'use client';

import React, { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { NbButton } from '@nightbite/web-ui';
import { useStore } from '@/components/StoreContext';

const CATEGORIES = [
  'DELAYED_ORDER',
  'MISSING_PRODUCT',
  'INCORRECT_PRODUCT',
  'DAMAGED_PRODUCT',
  'FOOD_QUALITY',
  'PAYMENTS',
  'REFUNDS',
  'DELIVERY',
  'ACCOUNT',
  'PRIVACY_REQUEST',
] as const;

function SupportTicketsContent() {
  const params = useSearchParams();
  const initialOrder = params.get('order') ?? '';
  const { supportTickets, submitSupportTicket } = useStore();

  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [orderNumber, setOrderNumber] = useState(initialOrder);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await submitSupportTicket({
        category,
        orderNumber: orderNumber.trim() || undefined,
        subject,
        message,
      });
      setSubject('');
      setMessage('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div className="border-b border-[#E2E5F0] pb-4">
        <h1 className="font-display text-2xl font-black text-[#141D38]">Support Tickets &amp; Grievances</h1>
        <p className="text-xs text-[#646E88] mt-1">
          Direct visibility to Operations &amp; Grievance Desk · Acknowledgement SLA: within 48 hours.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-[#E2E5F0] bg-white p-6 text-sm shadow-xs">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="tkt-cat" className="block text-xs font-bold mb-1">Issue Category</label>
            <select id="tkt-cat" value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c.replaceAll('_', ' ')}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="tkt-ord" className="block text-xs font-bold mb-1">Order Number (optional)</label>
            <input id="tkt-ord" value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} placeholder="e.g. NB-123456" className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" />
          </div>
        </div>
        <div>
          <label htmlFor="tkt-subj" className="block text-xs font-bold mb-1">Subject *</label>
          <input id="tkt-subj" required minLength={5} value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" />
        </div>
        <div>
          <label htmlFor="tkt-msg" className="block text-xs font-bold mb-1">Description *</label>
          <textarea id="tkt-msg" required minLength={10} rows={4} value={message} onChange={(e) => setMessage(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" />
        </div>
        <NbButton type="submit">Submit Support Ticket</NbButton>
      </form>

      {supportTickets.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-display text-lg font-extrabold text-[#141D38]">Your Recorded Tickets</h2>
          {supportTickets.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E5F0] bg-white p-4 text-sm shadow-xs">
              <div>
                <p className="font-bold text-[#141D38]">
                  {t.ticketNumber} · {t.subject}
                </p>
                <p className="text-xs text-[#646E88]">
                  {t.category} {t.orderNumber ? `· Order ${t.orderNumber}` : ''} · {t.hostelLabel}
                </p>
              </div>
              <span className="rounded-lg bg-[#EEEDFC] border border-[#C7C3F6] px-2.5 py-1 text-xs font-extrabold text-[#4B3ED4]">
                {t.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SupportTicketsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-4xl px-4 py-8 text-sm">Loading support tickets...</div>}>
      <SupportTicketsContent />
    </Suspense>
  );
}
