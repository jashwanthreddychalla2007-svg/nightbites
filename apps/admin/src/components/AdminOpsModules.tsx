'use client';

import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Check,
  ClipboardList,
  Copy,
  Download,
  Eye,
  EyeOff,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';
import { formatInrPaise } from '@nightbite/localization';
import { BANNER_PRESETS, ProductPhotoEditor } from './ProductPhotoEditor';
import type {
  AdminBannerView,
  AdminCategoryView,
  AdminCouponView,
  AdminRiderView,
} from '@nightbite/domain-types';

export function BannersPanel({
  scopeLabel,
  banners,
  onCreate,
  onToggle,
  onUpdateImage,
  onDelete,
}: {
  scopeLabel?: string;
  banners: AdminBannerView[];
  onCreate: (input: Omit<AdminBannerView, 'id'> & { applyToAllHostels?: boolean }) => void;
  onToggle: (id: string, isActive: boolean) => void;
  onUpdateImage: (id: string, imageUrl: string) => void;
  onDelete: (id: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Order Now');
  const [ctaHref, setCtaHref] = useState('/snacks');
  const [imageUrl, setImageUrl] = useState('/images/banners/banner-1.svg');
  const [sortOrder, setSortOrder] = useState('1');
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [applyGlobal, setApplyGlobal] = useState(false);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#E2E5F0] bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-black text-[#141D38] flex items-center gap-2">
              <ImageIcon className="h-5 w-5 text-[#4B3ED4]" /> Homepage Banners{scopeLabel ? ` · ${scopeLabel}` : ''}
            </h2>
            <p className="text-xs text-[#646E88] mt-0.5">
              {scopeLabel
                ? `Manage homepage hero banners shown to ${scopeLabel} residents.`
                : 'Create hero banners and upload/crop custom 5:1 banner artwork for the customer homepage.'}
            </p>
          </div>
          {scopeLabel && (
            <label className="flex items-center gap-2 rounded-lg border border-[#E2E5F0] bg-[#F8F9FC] px-3 py-1.5 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={applyGlobal} onChange={(e) => setApplyGlobal(e.target.checked)} className="accent-[#4B3ED4]" />
              <span>Share across All Hostels</span>
            </label>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim() || !subtitle.trim()) return;
            onCreate({
              title: title.trim(),
              subtitle: subtitle.trim(),
              ctaLabel: ctaLabel.trim() || 'Explore',
              ctaHref: ctaHref.trim() || '/snacks',
              imageUrl: imageUrl.trim() || '/images/banners/banner-1.svg',
              sortOrder: Math.max(0, Number(sortOrder || 0)),
              isActive: true,
              applyToAllHostels: applyGlobal,
            });
            setTitle('');
            setSubtitle('');
          }}
          className="space-y-4 text-xs"
        >
          <div className="grid gap-3 sm:grid-cols-3 items-end">
            <div>
              <label className="block font-bold mb-1">Banner Title</label>
              <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Exam Week Midnight Combos" className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold mb-1">Subtitle / Offer Message</label>
              <input required value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="Flat ₹25 off orders above ₹149 using STUDY50" className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" />
            </div>
            <div>
              <label className="block font-bold mb-1">CTA Label</label>
              <input required value={ctaLabel} onChange={(e) => setCtaLabel(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" />
            </div>
            <div>
              <label className="block font-bold mb-1">Target Route</label>
              <select value={ctaHref} onChange={(e) => setCtaHref(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2">
                <option value="/snacks">Snacks Storefront (/snacks)</option>
                <option value="/fresh-meals">Canteen Meals (/fresh-meals)</option>
                <option value="/combos">Study Combos (/combos)</option>
                <option value="/offers">Offers (/offers)</option>
              </select>
            </div>
            <div className="flex gap-2 items-end">
              <div className="w-24">
                <label className="block font-bold mb-1">Sort Order</label>
                <input type="number" min="0" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" />
              </div>
              <NbButton type="submit" size="sm" className="flex-1">
                <Plus className="h-3.5 w-3.5" /> Add Banner
              </NbButton>
            </div>
          </div>

          <ProductPhotoEditor
            value={imageUrl}
            onChange={setImageUrl}
            aspectPreset="banner"
            title="New Banner Photo Upload & 5:1 Crop Adjuster"
            presets={BANNER_PRESETS}
          />
        </form>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {banners.map((b) => (
          <div key={b.id} className="rounded-2xl border border-[#E2E5F0] bg-white p-4 shadow-xs flex flex-col justify-between gap-3 text-xs">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className={`rounded px-2 py-0.5 text-[10px] font-black ${b.isActive ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#F3F4F6] text-[#646E88]'}`}>
                  {b.isActive ? 'ACTIVE' : 'HIDDEN'}
                </span>
                <span className="text-[11px] font-bold text-[#646E88]">Sort #{b.sortOrder} · {b.ctaHref}</span>
              </div>
              <img src={b.imageUrl} alt={b.title} className="aspect-[5/1] w-full rounded-xl object-cover border border-[#E2E5F0] bg-[#F4F5FA]" />
              <h3 className="font-display text-base font-black text-[#141D38]">{b.title}</h3>
              <p className="text-[#475069]">{b.subtitle}</p>
            </div>

            {editingBannerId === b.id && (
              <ProductPhotoEditor
                value={b.imageUrl}
                onChange={(nextUrl) => onUpdateImage(b.id, nextUrl)}
                aspectPreset="banner"
                title={`Adjust Photo · ${b.title}`}
                presets={BANNER_PRESETS}
              />
            )}

            <div className="flex justify-between items-center border-t border-[#F3F4F6] pt-2.5">
              <span className="font-bold text-[#4B3ED4]">CTA: {b.ctaLabel}</span>
              <div className="flex gap-2">
                <NbButton size="sm" variant="secondary" onClick={() => setEditingBannerId(editingBannerId === b.id ? null : b.id)}>
                  {editingBannerId === b.id ? 'Done' : 'Edit Photo'}
                </NbButton>
                <NbButton size="sm" variant="secondary" onClick={() => onToggle(b.id, !b.isActive)}>
                  {b.isActive ? 'Hide' : 'Show'}
                </NbButton>
                <button type="button" onClick={() => onDelete(b.id)} className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-1.5 text-[#DC2626] cursor-pointer" aria-label={`Delete banner ${b.title}`}>
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CategoriesPanel({
  scopeLabel,
  categories,
  onCreate,
  onToggle,
  onDelete,
}: {
  scopeLabel?: string;
  categories: AdminCategoryView[];
  onCreate: (input: { slug: string; name: string; iconName: string; sortOrder: number; isActive: boolean; applyToAllHostels?: boolean }) => void;
  onToggle: (id: string, isActive: boolean) => void;
  onDelete: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [iconName, setIconName] = useState('sparkles');
  const [sortOrder, setSortOrder] = useState('10');
  const [applyGlobal, setApplyGlobal] = useState(false);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#E2E5F0] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-black text-[#141D38] flex items-center gap-2">
              <Layers className="h-5 w-5 text-[#4B3ED4]" /> Categories Management{scopeLabel ? ` · ${scopeLabel}` : ''}
            </h2>
            <p className="text-xs text-[#646E88] mt-0.5">
              {scopeLabel
                ? `Configure category visibility, ordering, and hostel-specific categories independently for ${scopeLabel}.`
                : 'Add, organize, or pause storefront categories synced with product grouping.'}
            </p>
          </div>
          {scopeLabel && (
            <label className="flex items-center gap-2 rounded-lg border border-[#E2E5F0] bg-[#F8F9FC] px-3 py-1.5 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={applyGlobal} onChange={(e) => setApplyGlobal(e.target.checked)} className="accent-[#4B3ED4]" />
              <span>Share new category across All Hostels</span>
            </label>
          )}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            const computedSlug = (slug.trim() || name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')).replace(/^-|-$/g, '');
            onCreate({
              name: name.trim(),
              slug: computedSlug,
              iconName: iconName.trim() || 'tag',
              sortOrder: Math.max(0, Number(sortOrder || 0)),
              isActive: true,
              applyToAllHostels: applyGlobal,
            });
            setName('');
            setSlug('');
          }}
          className="mt-4 grid gap-3 sm:grid-cols-5 text-xs items-end"
        >
          <div className="sm:col-span-2">
            <label className="block font-bold mb-1">Category Name</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Energy Drinks" className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" />
          </div>
          <div>
            <label className="block font-bold mb-1">Slug</label>
            <input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="energy-drinks" className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-mono" />
          </div>
          <div>
            <label className="block font-bold mb-1">Sort Order</label>
            <input type="number" min="0" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" />
          </div>
          <NbButton type="submit" size="sm">
            <Plus className="h-3.5 w-3.5" /> Add Category
          </NbButton>
        </form>
      </div>

      <div className="rounded-2xl border border-[#E2E5F0] bg-white overflow-x-auto text-xs shadow-xs">
        <table className="w-full text-left">
          <thead className="border-b bg-[#F8F9FC]">
            <tr>
              <th className="p-3">Category</th>
              <th className="p-3">Slug</th>
              <th className="p-3">Order</th>
              <th className="p-3">Items</th>
              <th className="p-3">Status</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {categories.map((c) => (
              <tr key={c.id}>
                <td className="p-3 font-extrabold text-[#141D38]">{c.name}</td>
                <td className="p-3 font-mono text-[#646E88]">{c.slug}</td>
                <td className="p-3">{c.sortOrder}</td>
                <td className="p-3 font-bold">{c.productCount ?? 0}</td>
                <td className="p-3">
                  <span className={`rounded px-2 py-0.5 text-[10px] font-black ${c.isActive ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#F3F4F6] text-[#646E88]'}`}>
                    {c.isActive ? 'ACTIVE' : 'PAUSED'}
                  </span>
                </td>
                <td className="p-3 flex gap-2">
                  <NbButton size="sm" variant="secondary" onClick={() => onToggle(c.id, !c.isActive)}>
                    {c.isActive ? 'Pause' : 'Enable'}
                  </NbButton>
                  <button type="button" onClick={() => onDelete(c.id)} className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-1.5 text-[#DC2626] cursor-pointer" aria-label={`Remove ${c.name}`}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function RidersPanel({
  riders,
  hostelCodes,
  defaultHostelCode,
  riderPortalUrl,
  onCreate,
  onUpdate,
}: {
  riders: AdminRiderView[];
  hostelCodes: string[];
  defaultHostelCode?: string;
  riderPortalUrl: string;
  onCreate: (input: {
    displayName: string;
    phone: string;
    username: string;
    passcode: string;
    vehicleType: 'ON_FOOT' | 'BICYCLE' | 'SCOOTER';
    assignedHostelCode: string;
  }) => Promise<AdminRiderView | void> | void;
  onUpdate: (
    id: string,
    patch: Partial<AdminRiderView> & { username?: string; passcode?: string },
  ) => Promise<void> | void;
}) {
  const defaultHostel = defaultHostelCode ?? hostelCodes[0] ?? 'BH13';
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [assignedHostelCode, setAssignedHostelCode] = useState(defaultHostel);
  const [username, setUsername] = useState('');

  useEffect(() => {
    if (defaultHostelCode) {
      setAssignedHostelCode(defaultHostelCode);
    }
  }, [defaultHostelCode]);
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(true);
  const [vehicleType, setVehicleType] = useState<'ON_FOOT' | 'BICYCLE' | 'SCOOTER'>('ON_FOOT');
  const [creating, setCreating] = useState(false);
  const [issuedCreds, setIssuedCreds] = useState<{
    displayName: string;
    username: string;
    passcode: string;
    staffCode: string;
    assignedHostelCode: string;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);
  const [resetRiderId, setResetRiderId] = useState<string | null>(null);
  const [resetPasscodeDraft, setResetPasscodeDraft] = useState('');

  const buildHostelUsername = (hostel: string, name: string) => {
    const hSlug = hostel.toLowerCase().replace(/[^a-z0-9]/g, '') || 'campus';
    const nSlug = name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'rider';
    const suffix = String(Math.floor(10 + Math.random() * 89));
    return `${hSlug}.${nSlug}${suffix}`;
  };

  const generateRandomPasscode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = 'NB-';
    for (let i = 0; i < 6; i += 1) {
      code += chars[Math.floor(Math.random() * chars.length)] ?? '7';
    }
    return code;
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#E2E5F0] bg-white p-5 shadow-xs space-y-4">
        <div>
          <h2 className="font-display text-lg font-black text-[#141D38] flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-[#4B3ED4]" /> Delivery Staff &amp; Hostel Rider Credentials
          </h2>
          <p className="text-xs text-[#646E88] mt-0.5">
            Create hostel-assigned delivery accounts with unique usernames and hashed shift passcodes for {riderPortalUrl}.
          </p>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!displayName.trim() || !phone.trim() || creating) return;
            const resolvedUsername = (username.trim() || buildHostelUsername(assignedHostelCode, displayName)).toLowerCase();
            const resolvedPasscode = passcode.trim() || generateRandomPasscode();
            if (resolvedPasscode.length < 6) return;
            setCreating(true);
            try {
              const created = await onCreate({
                displayName: displayName.trim(),
                phone: phone.trim(),
                username: resolvedUsername,
                passcode: resolvedPasscode,
                vehicleType,
                assignedHostelCode,
              });
              setIssuedCreds({
                displayName: displayName.trim(),
                username: created?.username ?? resolvedUsername,
                passcode: resolvedPasscode,
                staffCode: created?.staffCode ?? `NB-${assignedHostelCode.replace(/[^A-Z0-9]/g, '')}`,
                assignedHostelCode,
              });
              setDisplayName('');
              setPhone('');
              setUsername('');
              setPasscode('');
            } finally {
              setCreating(false);
            }
          }}
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs items-end"
        >
          <div>
            <label className="block font-bold mb-1">Assigned Hostel *</label>
            <select
              value={assignedHostelCode}
              onChange={(e) => {
                const nextHostel = e.target.value;
                setAssignedHostelCode(nextHostel);
                if (displayName.trim() && !username.trim()) {
                  setUsername(buildHostelUsername(nextHostel, displayName));
                }
              }}
              className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-bold"
            >
              {hostelCodes.map((code) => (
                <option key={code} value={code}>{code}</option>
              ))}
              <option value="ALL">ALL HOSTELS</option>
            </select>
          </div>
          <div>
            <label className="block font-bold mb-1">Rider Full Name *</label>
            <input
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Rohit Kumar"
              className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Phone Number *</label>
            <input
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98..."
              className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold">Username *</label>
              <button
                type="button"
                onClick={() => setUsername(buildHostelUsername(assignedHostelCode, displayName || 'runner'))}
                className="text-[10px] font-extrabold text-[#4B3ED4] hover:underline cursor-pointer inline-flex items-center gap-0.5"
              >
                <Sparkles className="h-3 w-3" /> Auto
              </button>
            </div>
            <input
              required
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
              placeholder="bh13.runner1"
              className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-mono"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold">Passcode (min 6) *</label>
              <button
                type="button"
                onClick={() => setPasscode(generateRandomPasscode())}
                className="text-[10px] font-extrabold text-[#4B3ED4] hover:underline cursor-pointer inline-flex items-center gap-0.5"
              >
                <KeyRound className="h-3 w-3" /> Generate
              </button>
            </div>
            <div className="relative">
              <input
                required
                minLength={6}
                type={showPasscode ? 'text' : 'password'}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="NB-482910"
                className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] pl-3 pr-8 py-2 font-mono"
              />
              <button
                type="button"
                aria-label="Toggle passcode visibility"
                onClick={() => setShowPasscode((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#646E88] cursor-pointer"
              >
                {showPasscode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <label className="block font-bold mb-1">Mode</label>
              <select
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value as 'ON_FOOT' | 'BICYCLE' | 'SCOOTER')}
                className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-2.5 py-2"
              >
                <option value="ON_FOOT">On Foot</option>
                <option value="BICYCLE">Bicycle</option>
                <option value="SCOOTER">Scooter</option>
              </select>
            </div>
            <NbButton type="submit" size="sm" disabled={creating}>
              <Plus className="h-3.5 w-3.5" /> {creating ? 'Saving...' : 'Create'}
            </NbButton>
          </div>
        </form>

        {issuedCreds && (
          <div className="rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 text-xs flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="font-extrabold text-[#15803D]">
                Rider Credentials Ready — Share Privately with {issuedCreds.displayName} ({issuedCreds.assignedHostelCode})
              </p>
              <p className="font-mono text-[#141D38]">
                Portal: <strong>{riderPortalUrl}</strong> · Username: <strong>{issuedCreds.username}</strong> · Passcode: <strong>{issuedCreds.passcode}</strong> · Staff Code: <strong>{issuedCreds.staffCode}</strong>
              </p>
            </div>
            <div className="flex gap-2">
              <NbButton
                size="sm"
                variant="secondary"
                onClick={() => {
                  const text = `Nightbite Rider Login\nPortal: ${riderPortalUrl}\nHostel: ${issuedCreds.assignedHostelCode}\nUsername: ${issuedCreds.username}\nPasscode: ${issuedCreds.passcode}`;
                  void navigator.clipboard?.writeText(text);
                  setCopiedCreds(true);
                  setTimeout(() => setCopiedCreds(false), 2000);
                }}
              >
                {copiedCreds ? <Check className="h-3.5 w-3.5 text-[#15803D]" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedCreds ? 'Copied' : 'Copy Credentials'}
              </NbButton>
              <NbButton size="sm" variant="secondary" onClick={() => setIssuedCreds(null)}>
                Dismiss
              </NbButton>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-[#E2E5F0] bg-white overflow-x-auto text-xs shadow-xs">
        <table className="w-full text-left">
          <thead className="border-b bg-[#F8F9FC]">
            <tr>
              <th className="p-3">Runner</th>
              <th className="p-3">Username / Staff Code</th>
              <th className="p-3">Phone</th>
              <th className="p-3">Assigned Hostel</th>
              <th className="p-3">Duty Status</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {riders.length === 0 ? (
              <tr><td colSpan={6} className="p-5 text-center text-[#646E88]">No delivery runners added yet.</td></tr>
            ) : (
              riders.map((r) => (
                <tr key={r.id}>
                  <td className="p-3">
                    <p className="font-extrabold text-[#141D38]">{r.displayName}</p>
                    <p className="text-[10px] text-[#646E88]">{r.vehicleType} · {r.hasPasscode ? 'Passcode protected' : 'Legacy phone login'}</p>
                  </td>
                  <td className="p-3 font-mono">
                    <p className="font-bold text-[#4B3ED4]">{r.username ? `@${r.username}` : 'Unset'}</p>
                    {r.staffCode && <p className="text-[10px] text-[#646E88]">{r.staffCode}</p>}
                  </td>
                  <td className="p-3 font-mono">{r.phone}</td>
                  <td className="p-3">
                    <select
                      aria-label={`Hostel for ${r.displayName}`}
                      value={r.assignedHostelCode}
                      onChange={(e) => void onUpdate(r.id, { assignedHostelCode: e.target.value })}
                      className="rounded-lg border border-[#E2E5F0] bg-[#F8F9FC] px-2 py-1 text-xs font-bold"
                    >
                      {hostelCodes.map((code) => (
                        <option key={code} value={code}>{code}</option>
                      ))}
                      <option value="ALL">ALL</option>
                    </select>
                  </td>
                  <td className="p-3">
                    <span className={`rounded px-2 py-0.5 text-[10px] font-black ${r.isOnline ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#F3F4F6] text-[#646E88]'}`}>
                      {r.isOnline ? 'ON DUTY' : 'OFFLINE'}
                    </span>
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1.5 items-center">
                      <NbButton size="sm" variant="secondary" onClick={() => void onUpdate(r.id, { isOnline: !r.isOnline })}>
                        {r.isOnline ? 'Set Offline' : 'Set On Duty'}
                      </NbButton>
                      <NbButton size="sm" variant={r.isActive ? 'secondary' : 'danger'} onClick={() => void onUpdate(r.id, { isActive: !r.isActive })}>
                        {r.isActive ? 'Active' : 'Suspended'}
                      </NbButton>
                      {resetRiderId === r.id ? (
                        <div className="flex items-center gap-1">
                          <input
                            value={resetPasscodeDraft}
                            onChange={(e) => setResetPasscodeDraft(e.target.value)}
                            placeholder="New passcode (6+)"
                            className="w-32 rounded-lg border border-[#E2E5F0] bg-[#F4F5FA] px-2 py-1 font-mono"
                          />
                          <NbButton
                            size="sm"
                            onClick={async () => {
                              const nextCode = resetPasscodeDraft.trim() || generateRandomPasscode();
                              if (nextCode.length < 6) return;
                              await onUpdate(r.id, { passcode: nextCode });
                              setIssuedCreds({
                                displayName: r.displayName,
                                username: r.username ?? r.phone,
                                passcode: nextCode,
                                staffCode: r.staffCode ?? `NB-${r.assignedHostelCode}`,
                                assignedHostelCode: r.assignedHostelCode,
                              });
                              setResetRiderId(null);
                              setResetPasscodeDraft('');
                            }}
                          >
                            Save
                          </NbButton>
                          <button type="button" onClick={() => setResetRiderId(null)} className="text-[11px] text-[#646E88] hover:underline px-1 cursor-pointer">
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <NbButton
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setResetRiderId(r.id);
                            setResetPasscodeDraft(generateRandomPasscode());
                          }}
                        >
                          <KeyRound className="h-3 w-3" /> Reset Passcode
                        </NbButton>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CouponsPanel({
  scopeLabel,
  coupons,
  onCreate,
  onToggle,
  onDelete,
}: {
  scopeLabel?: string;
  coupons: AdminCouponView[];
  onCreate: (input: {
    code: string;
    discountType: 'FLAT_PAISE' | 'PERCENT_BPS';
    discountValue: number;
    maxDiscountPaise: number | null;
    minOrderPaise: number;
    firstOrderOnly: boolean;
    daysValid: number;
    applyToAllHostels?: boolean;
  }) => void;
  onToggle: (id: string, isActive: boolean) => void;
  onDelete: (id: string) => void;
}) {
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'FLAT_PAISE' | 'PERCENT_BPS'>('FLAT_PAISE');
  const [valueInput, setValueInput] = useState('25');
  const [maxCapRupees, setMaxCapRupees] = useState('40');
  const [minOrderRupees, setMinOrderRupees] = useState('149');
  const [firstOrderOnly, setFirstOrderOnly] = useState(false);
  const [applyGlobal, setApplyGlobal] = useState(false);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#E2E5F0] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-black text-[#141D38] flex items-center gap-2">
              <Tag className="h-5 w-5 text-[#4B3ED4]" /> Promo Coupons &amp; Offers{scopeLabel ? ` · ${scopeLabel}` : ''}
            </h2>
            <p className="text-xs text-[#646E88] mt-0.5">
              {scopeLabel
                ? `Create & manage promo coupons scoped specifically to ${scopeLabel} (or share across all hostels).`
                : 'Server-verified coupons with no stacking abuse, enforced on both Web Checkout and NestJS Checkout API.'}
            </p>
          </div>
          {scopeLabel && (
            <label className="flex items-center gap-2 rounded-lg border border-[#E2E5F0] bg-[#F8F9FC] px-3 py-1.5 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={applyGlobal} onChange={(e) => setApplyGlobal(e.target.checked)} className="accent-[#4B3ED4]" />
              <span>Allow across All Hostels</span>
            </label>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!code.trim()) return;
            const numVal = Math.max(1, Number(valueInput || 1));
            const discountValue = discountType === 'FLAT_PAISE' ? Math.round(numVal * 100) : Math.round(numVal * 100);
            const maxDiscountPaise =
              discountType === 'PERCENT_BPS'
                ? Math.max(100, Math.round(Number(maxCapRupees || 40) * 100))
                : discountValue;
            onCreate({
              code: code.trim().toUpperCase(),
              discountType,
              discountValue,
              maxDiscountPaise,
              minOrderPaise: Math.max(0, Math.round(Number(minOrderRupees || 0) * 100)),
              firstOrderOnly,
              daysValid: 90,
              applyToAllHostels: applyGlobal,
            });
            setCode('');
          }}
          className="mt-4 grid gap-3 sm:grid-cols-6 text-xs items-end"
        >
          <div>
            <label className="block font-bold mb-1">Coupon Code</label>
            <input required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="MIDNIGHT20" className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-mono uppercase" />
          </div>
          <div>
            <label className="block font-bold mb-1">Type</label>
            <select value={discountType} onChange={(e) => setDiscountType(e.target.value as 'FLAT_PAISE' | 'PERCENT_BPS')} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2">
              <option value="FLAT_PAISE">Flat ₹ Off</option>
              <option value="PERCENT_BPS">Percent % Off</option>
            </select>
          </div>
          <div>
            <label className="block font-bold mb-1">{discountType === 'FLAT_PAISE' ? 'Discount (₹)' : 'Percent (%)'}</label>
            <input type="number" min="1" value={valueInput} onChange={(e) => setValueInput(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" />
          </div>
          <div>
            <label className="block font-bold mb-1">Min Order (₹)</label>
            <input type="number" min="0" value={minOrderRupees} onChange={(e) => setMinOrderRupees(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" />
          </div>
          <label className="flex items-center gap-2 font-bold py-2 cursor-pointer">
            <input type="checkbox" checked={firstOrderOnly} onChange={(e) => setFirstOrderOnly(e.target.checked)} className="h-4 w-4 accent-[#4B3ED4]" />
            <span>1st Order Only</span>
          </label>
          <NbButton type="submit" size="sm">
            <Plus className="h-3.5 w-3.5" /> Save Coupon
          </NbButton>
          {discountType === 'PERCENT_BPS' && (
            <div className="sm:col-span-2">
              <label className="block font-bold mb-1">Max Discount Cap (₹)</label>
              <input type="number" min="1" value={maxCapRupees} onChange={(e) => setMaxCapRupees(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" />
            </div>
          )}
        </form>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {coupons.map((cp) => (
          <div key={cp.id} className="rounded-2xl border border-[#E2E5F0] bg-white p-4 shadow-xs flex items-center justify-between gap-3 text-xs">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-black text-[#141D38]">{cp.code}</span>
                <span className={`rounded px-2 py-0.5 text-[10px] font-black ${cp.isActive ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#F3F4F6] text-[#646E88]'}`}>
                  {cp.isActive ? 'ACTIVE' : 'PAUSED'}
                </span>
                {cp.firstOrderOnly && <span className="rounded bg-[#EEEDFC] px-2 py-0.5 text-[10px] font-bold text-[#4B3ED4]">1st Order</span>}
              </div>
              <p className="text-[#475069] mt-1 font-semibold">
                {cp.discountType === 'FLAT_PAISE'
                  ? `Flat ${formatInrPaise(cp.discountValue)} off`
                  : `${(cp.discountValue / 100).toFixed(0)}% off${cp.maxDiscountPaise ? ` (up to ${formatInrPaise(cp.maxDiscountPaise)})` : ''}`}{' '}
                · Min Order {formatInrPaise(cp.minOrderPaise)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <NbButton size="sm" variant="secondary" onClick={() => onToggle(cp.id, !cp.isActive)}>
                {cp.isActive ? 'Pause' : 'Enable'}
              </NbButton>
              <button type="button" onClick={() => onDelete(cp.id)} className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-1.5 text-[#DC2626] cursor-pointer" aria-label={`Delete coupon ${cp.code}`}>
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ReportsPanel({
  scopeLabel,
  orders,
  hostelBreakdown,
  topProducts = [],
  onExportCsv,
}: {
  scopeLabel?: string;
  orders: Array<{ orderNumber: string; hostelCode: string; status: string; totalPayablePaise: number; deliveryFeePaise: number; createdAt: string }>;
  hostelBreakdown: Array<{ hostelCode: string; hostelName: string; orderCount: number; gmvPaise: number }>;
  topProducts?: Array<{ productId: string; name: string; unitsSold: number; revenuePaise: number }>;
  onExportCsv: () => void;
}) {
  const validOrders = orders.filter((o) => o.status !== 'CANCELLED');
  const totalGmv = validOrders.reduce((s, o) => s + o.totalPayablePaise, 0);
  const totalDelivery = validOrders.reduce((s, o) => s + (o.deliveryFeePaise ?? 0), 0);
  const delivered = orders.filter((o) => o.status === 'DELIVERED').length;
  const cancelled = orders.filter((o) => o.status === 'CANCELLED').length;
  const aov = validOrders.length > 0 ? Math.round(totalGmv / validOrders.length) : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E5F0] bg-white p-5 shadow-xs">
        <div>
          <h2 className="font-display text-lg font-black text-[#141D38] flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#4B3ED4]" /> Operations &amp; Sales Reports{scopeLabel ? ` · ${scopeLabel}` : ''}
          </h2>
          <p className="text-xs text-[#646E88] mt-0.5">
            {scopeLabel
              ? `Live orders, delivery fees, AOV, and top sellers calculated strictly for ${scopeLabel}.`
              : 'Live order metrics calculated exclusively from recorded NIGHTBITE orders across all hostels.'}
          </p>
        </div>
        <NbButton size="sm" variant="secondary" onClick={onExportCsv}>
          <Download className="h-3.5 w-3.5" /> Export {scopeLabel ?? 'All'} CSV
        </NbButton>
      </div>

      <div className="grid gap-4 sm:grid-cols-5 text-xs">
        <div className="rounded-2xl border border-[#E2E5F0] bg-white p-4"><p className="text-[#646E88]">Recorded Orders</p><p className="mt-1 text-xl font-black">{orders.length}</p></div>
        <div className="rounded-2xl border border-[#E2E5F0] bg-white p-4"><p className="text-[#646E88]">Delivered / Cancelled</p><p className="mt-1 text-xl font-black">{delivered} / <span className="text-[#DC2626]">{cancelled}</span></p></div>
        <div className="rounded-2xl border border-[#E2E5F0] bg-white p-4"><p className="text-[#646E88]">Recorded GMV</p><p className="mt-1 text-xl font-black text-[#15803D]">{formatInrPaise(totalGmv)}</p></div>
        <div className="rounded-2xl border border-[#E2E5F0] bg-white p-4"><p className="text-[#646E88]">Delivery Revenue</p><p className="mt-1 text-xl font-black text-[#4B3ED4]">{formatInrPaise(totalDelivery)}</p></div>
        <div className="rounded-2xl border border-[#E2E5F0] bg-white p-4"><p className="text-[#646E88]">Avg Order Value</p><p className="mt-1 text-xl font-black">{formatInrPaise(aov)}</p></div>
      </div>

      {topProducts.length > 0 && (
        <div className="rounded-2xl border border-[#E2E5F0] bg-white overflow-x-auto text-xs shadow-xs">
          <div className="border-b px-4 py-3 font-extrabold text-[#141D38]">
            Top Selling Products{scopeLabel ? ` in ${scopeLabel}` : ''}
          </div>
          <table className="w-full text-left">
            <thead className="border-b bg-[#F8F9FC]">
              <tr>
                <th className="p-3">Rank</th>
                <th className="p-3">Product</th>
                <th className="p-3">Units Sold</th>
                <th className="p-3">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {topProducts.map((tp, idx) => (
                <tr key={tp.productId}>
                  <td className="p-3 font-mono font-bold text-[#4B3ED4]">#{idx + 1}</td>
                  <td className="p-3 font-extrabold text-[#141D38]">{tp.name}</td>
                  <td className="p-3 font-bold">{tp.unitsSold}</td>
                  <td className="p-3 font-bold text-[#15803D]">{formatInrPaise(tp.revenuePaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="rounded-2xl border border-[#E2E5F0] bg-white overflow-x-auto text-xs shadow-xs">
        <div className="border-b px-4 py-3 font-extrabold text-[#141D38]">Orders &amp; GMV by Hostel</div>
        <table className="w-full text-left">
          <thead className="border-b bg-[#F8F9FC]">
            <tr>
              <th className="p-3">Hostel Code</th>
              <th className="p-3">Hostel Name</th>
              <th className="p-3">Orders</th>
              <th className="p-3">Gross Value</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {hostelBreakdown.map((h) => (
              <tr key={h.hostelCode}>
                <td className="p-3 font-mono font-bold">{h.hostelCode}</td>
                <td className="p-3">{h.hostelName}</td>
                <td className="p-3 font-bold">{h.orderCount}</td>
                <td className="p-3 font-bold text-[#15803D]">{formatInrPaise(h.gmvPaise)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AuditLogsPanel({
  logs,
  onSync,
}: {
  logs: Array<{ id: string; timestamp: string; action: string; detail: string }>;
  onSync: () => void;
}) {
  const [filter, setFilter] = useState('');
  const filtered = logs.filter(
    (l) => !filter.trim() || l.action.toLowerCase().includes(filter.toLowerCase()) || l.detail.toLowerCase().includes(filter.toLowerCase()),
  );

  return (
    <div className="rounded-2xl border border-[#E2E5F0] bg-white p-5 shadow-xs space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-black text-[#141D38] flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-[#4B3ED4]" /> Audit Logs ({filtered.length})
          </h2>
          <p className="text-[#646E88] mt-0.5">Immutable record of store status overrides, hours edits, fees, hostels, coupons, and product changes.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[#646E88] absolute left-2.5 top-2" />
            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter action..." className="rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] pl-8 pr-3 py-1.5" />
          </div>
          <NbButton size="sm" variant="secondary" onClick={onSync}>Sync DB Logs</NbButton>
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="text-[#646E88]">No matching audit entries recorded yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="border-b bg-[#F8F9FC]">
              <tr>
                <th className="p-2.5">Timestamp</th>
                <th className="p-2.5">Action</th>
                <th className="p-2.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map((a) => (
                <tr key={a.id}>
                  <td className="p-2.5 text-[#646E88] whitespace-nowrap">{new Date(a.timestamp).toLocaleString()}</td>
                  <td className="p-2.5 font-mono font-extrabold text-[#141D38]">{a.action}</td>
                  <td className="p-2.5 text-[#374151]">{a.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
