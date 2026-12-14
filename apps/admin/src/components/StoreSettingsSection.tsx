'use client';

import React, { useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Clock,
  Copy,
  IndianRupee,
  Monitor,
  Moon,
  Power,
  PowerOff,
  RefreshCw,
  Sun,
} from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';
import { formatOperatingWindowBadge } from '@nightbite/business-rules';
import { formatInrPaise } from '@nightbite/localization';
import type { StoreAvailabilityMode, WeeklyOperatingDay } from '@nightbite/domain-types';

export type AdminThemePreference = 'light' | 'dark' | 'system';

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
const MINUTES = ['00', '15', '30', '45'] as const;

function parse24To12(hhmm: string): { hour12: number; minute: string; period: 'AM' | 'PM' } {
  const [hStr, mStr] = hhmm.split(':');
  const h24 = Number(hStr ?? 0) % 24;
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const mNum = Number(mStr ?? 0);
  const nearest = MINUTES.find((x) => Number(x) === mNum) ?? String(mNum).padStart(2, '0');
  return { hour12, minute: nearest, period };
}

function to24From12(hour12: number, minute: string, period: 'AM' | 'PM'): string {
  let h24 = hour12 % 12;
  if (period === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${minute.padStart(2, '0')}`;
}

export interface StoreSettingsSectionProps {
  scopeLabel?: string;
  availabilityMode: StoreAvailabilityMode;
  manualReason: string;
  isOpenNow: boolean;
  statusLabel: string;
  weeklyHours: WeeklyOperatingDay[];
  deliveryFeePaise: number;
  processingFeePaise: number;
  minOrderPaise?: number;
  commissionBps: number;
  maintenanceMode: boolean;
  campusSuspended: boolean;
  adminTheme: AdminThemePreference;
  pollIntervalSec: number;
  soundAlertsEnabled: boolean;
  onChangeManualReason: (val: string) => void;
  onChangeAvailabilityMode: (mode: StoreAvailabilityMode) => void;
  onRefreshStatus: () => void;
  onChangeWeeklyHours: (next: WeeklyOperatingDay[]) => void;
  onSaveWeeklyHours: (days: WeeklyOperatingDay[]) => void;
  onChangeDeliveryFeePaise: (paise: number) => void;
  onChangeProcessingFeePaise: (paise: number) => void;
  onChangeMinOrderPaise?: (paise: number) => void;
  onChangeCommissionBps: (bps: number) => void;
  onSaveCharges: () => void;
  onToggleMaintenance: () => void;
  onToggleCampusSuspended: () => void;
  onChangeAdminTheme: (theme: AdminThemePreference) => void;
  onChangePollIntervalSec: (sec: number) => void;
  onToggleSoundAlerts: () => void;
}

export function StoreSettingsSection(props: StoreSettingsSectionProps) {
  const [hoursNotice, setHoursNotice] = useState<string | null>(null);
  const [chargesNotice, setChargesNotice] = useState<string | null>(null);

  const updateDay = (dayOfWeek: number, patch: Partial<WeeklyOperatingDay>) => {
    const next = props.weeklyHours.map((d) => (d.dayOfWeek === dayOfWeek ? { ...d, ...patch } : d));
    props.onChangeWeeklyHours(next);
  };

  const copyMondayToAll = () => {
    const monday = props.weeklyHours.find((d) => d.dayOfWeek === 1) ?? props.weeklyHours[0];
    if (!monday) return;
    const next = props.weeklyHours.map((d) => ({
      ...d,
      isActive: monday.isActive,
      opensAt: monday.opensAt,
      closesAt: monday.closesAt,
    }));
    props.onChangeWeeklyHours(next);
    setHoursNotice('Copied Monday schedule to all 7 days. Click Save Operating Hours to persist.');
  };

  const modeReadout =
    props.availabilityMode === 'MANUAL_OPEN'
      ? 'Manual OPEN Override · Manually kept LIVE by Admin'
      : props.availabilityMode === 'MANUAL_CLOSED'
      ? 'Manual CLOSE Override · Store paused by Admin'
      : 'Automatic Schedule · Follows Weekly IST Hours';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl font-black text-[#141D38]">
            Store &amp; Checkout Settings{props.scopeLabel ? ` · ${props.scopeLabel}` : ''}
          </h2>
          <p className="text-xs text-[#646E88] mt-1">
            {props.scopeLabel
              ? `Independent availability, IST hours, fees, and checkout rules strictly for ${props.scopeLabel}.`
              : 'Manage default campus LIVE/CLOSED availability, operating hours (IST), checkout charges, and dashboard appearance.'}
          </p>
        </div>
        {props.scopeLabel && (
          <span className="rounded-lg border border-[#C7C3F6] bg-[#EEEDFC] px-3 py-1.5 text-xs font-extrabold text-[#4B3ED4]">
            Scoped to {props.scopeLabel}
          </span>
        )}
      </div>
      <section className="rounded-2xl border border-[#E2E5F0] bg-white p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="font-display text-lg font-black text-[#141D38]">Store Availability &amp; Operating Hours</h3>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-black ${
                  props.isOpenNow ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#FEE2E2] text-[#DC2626]'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${props.isOpenNow ? 'bg-[#16A34A]' : 'bg-[#DC2626]'}`} />
                {props.isOpenNow ? 'LIVE' : 'CLOSED'}
              </span>
            </div>
            <p className="text-xs text-[#475069]">
              Timezone: <strong>Asia/Kolkata (IST)</strong> · Mode: <strong className="text-[#4B3ED4]">{modeReadout}</strong>
            </p>
          </div>

          <button
            type="button"
            onClick={props.onRefreshStatus}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 text-xs font-extrabold text-[#141D38] hover:bg-[#EFEFEF] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh Status
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => props.onChangeAvailabilityMode('MANUAL_OPEN')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition-all cursor-pointer ${
              props.availabilityMode === 'MANUAL_OPEN'
                ? 'bg-[#15803D] text-white shadow-sm ring-2 ring-[#86EFAC]'
                : 'border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] hover:bg-[#DCFCE7]'
            }`}
          >
            <Power className="h-3.5 w-3.5" /> Open Store Manually
          </button>

          <button
            type="button"
            onClick={() => props.onChangeAvailabilityMode('MANUAL_CLOSED')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition-all cursor-pointer ${
              props.availabilityMode === 'MANUAL_CLOSED'
                ? 'bg-[#DC2626] text-white shadow-sm ring-2 ring-[#FCA5A5]'
                : 'border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] hover:bg-[#FEE2E2]'
            }`}
          >
            <PowerOff className="h-3.5 w-3.5" /> Close Store Manually
          </button>

          <button
            type="button"
            onClick={() => props.onChangeAvailabilityMode('AUTO')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition-all cursor-pointer ${
              props.availabilityMode === 'AUTO'
                ? 'bg-[#141D38] text-white shadow-sm ring-2 ring-[#D1D5DB]'
                : 'border border-[#E2E5F0] bg-[#F4F5FA] text-[#141D38] hover:bg-[#E2E5F0]'
            }`}
          >
            <Clock className="h-3.5 w-3.5" /> Use Automatic Schedule
          </button>
        </div>

        {(props.maintenanceMode || props.campusSuspended) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs font-bold text-[#DC2626]">
            <span>
              Blocked: {props.maintenanceMode ? 'Maintenance Mode is ACTIVE' : 'Emergency Campus Suspension is ACTIVE'}. Customers see Store CLOSED until cleared.
            </span>
            <NbButton
              type="button"
              size="sm"
              variant="danger"
              onClick={() => {
                if (props.maintenanceMode) props.onToggleMaintenance();
                if (props.campusSuspended) props.onToggleCampusSuspended();
              }}
            >
              Clear Lock &amp; Go Live
            </NbButton>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label htmlFor="store-override-reason" className="font-bold text-[#475069]">
            Override / Status Note (Optional):
          </label>
          <input
            id="store-override-reason"
            value={props.manualReason}
            onChange={(e) => props.onChangeManualReason(e.target.value)}
            placeholder="e.g. Exam night extension until 2:00 AM"
            className="flex-1 min-w-[220px] rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-1.5 text-xs text-[#141D38]"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 border-t border-[#F3F4F6] pt-4 text-xs">
          <div className="flex items-center justify-between rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] px-4 py-2.5">
            <div>
              <p className="font-extrabold text-[#141D38]">Maintenance Mode</p>
              <p className="text-[11px] text-[#646E88]">Hard-lock storefront checkout for system work</p>
            </div>
            <NbButton size="sm" variant={props.maintenanceMode ? 'danger' : 'secondary'} onClick={props.onToggleMaintenance}>
              {props.maintenanceMode ? 'ACTIVE' : 'Off'}
            </NbButton>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] px-4 py-2.5">
            <div>
              <p className="font-extrabold text-[#141D38]">Emergency Campus Suspension</p>
              <p className="text-[11px] text-[#646E88]">Pause campus dispatch due to weather/curfew</p>
            </div>
            <NbButton size="sm" variant={props.campusSuspended ? 'danger' : 'secondary'} onClick={props.onToggleCampusSuspended}>
              {props.campusSuspended ? 'SUSPENDED' : 'Normal'}
            </NbButton>
          </div>
        </div>
        <div className="space-y-3 border-t border-[#F3F4F6] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-[#141D38]">
                Weekly Operating Hours (12-Hour IST Display)
              </p>
              <p className="text-[11px] text-[#646E88] mt-0.5">
                Closing times earlier than opening times automatically apply past midnight into the next day (+1d).
              </p>
            </div>
            <button
              type="button"
              onClick={copyMondayToAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C7C3F6] bg-[#EEEDFC] px-3 py-1.5 text-xs font-extrabold text-[#4B3ED4] hover:bg-[#E0DEFA] cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" /> Copy Monday Hours to All Days
            </button>
          </div>

          <div className="space-y-2">
            {props.weeklyHours.map((day) => {
              const openParts = parse24To12(day.opensAt);
              const closeParts = parse24To12(day.closesAt);
              const extraMinuteOpen = MINUTES.includes(openParts.minute as (typeof MINUTES)[number])
                ? MINUTES
                : ([...MINUTES, openParts.minute] as const);
              const extraMinuteClose = MINUTES.includes(closeParts.minute as (typeof MINUTES)[number])
                ? MINUTES
                : ([...MINUTES, closeParts.minute] as const);

              return (
                <div
                  key={day.dayOfWeek}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] px-3.5 py-2.5 text-xs"
                >
                  <label className="flex items-center gap-2.5 w-32 font-extrabold text-[#141D38] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={day.isActive}
                      onChange={(e) => updateDay(day.dayOfWeek, { isActive: e.target.checked })}
                      className="h-4 w-4 accent-[#4B3ED4] rounded"
                    />
                    <span>{day.dayName}</span>
                  </label>

                  <div className="flex flex-wrap items-center gap-3 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] font-bold text-[#646E88] mr-1">Open</span>
                      <select
                        aria-label={`${day.dayName} open hour`}
                        value={openParts.hour12}
                        onChange={(e) =>
                          updateDay(day.dayOfWeek, {
                            opensAt: to24From12(Number(e.target.value), openParts.minute, openParts.period),
                          })
                        }
                        className="rounded-lg border border-[#E2E5F0] bg-white px-2 py-1 font-bold"
                      >
                        {HOURS_12.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                      <span>:</span>
                      <select
                        aria-label={`${day.dayName} open minute`}
                        value={openParts.minute}
                        onChange={(e) =>
                          updateDay(day.dayOfWeek, {
                            opensAt: to24From12(openParts.hour12, e.target.value, openParts.period),
                          })
                        }
                        className="rounded-lg border border-[#E2E5F0] bg-white px-2 py-1 font-bold"
                      >
                        {extraMinuteOpen.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                      <select
                        aria-label={`${day.dayName} open AM/PM`}
                        value={openParts.period}
                        onChange={(e) =>
                          updateDay(day.dayOfWeek, {
                            opensAt: to24From12(openParts.hour12, openParts.minute, e.target.value as 'AM' | 'PM'),
                          })
                        }
                        className="rounded-lg border border-[#E2E5F0] bg-white px-2 py-1 font-extrabold text-[#4B3ED4]"
                      >
                        <option value="AM">AM</option>
                        <option value="PM">PM</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] font-bold text-[#646E88] mr-1">Close</span>
                      <select
                        aria-label={`${day.dayName} close hour`}
                        value={closeParts.hour12}
                        onChange={(e) =>
                          updateDay(day.dayOfWeek, {
                            closesAt: to24From12(Number(e.target.value), closeParts.minute, closeParts.period),
                          })
                        }
                        className="rounded-lg border border-[#E2E5F0] bg-white px-2 py-1 font-bold"
                      >
                        {HOURS_12.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                      <span>:</span>
                      <select
                        aria-label={`${day.dayName} close minute`}
                        value={closeParts.minute}
                        onChange={(e) =>
                          updateDay(day.dayOfWeek, {
                            closesAt: to24From12(closeParts.hour12, e.target.value, closeParts.period),
                          })
                        }
                        className="rounded-lg border border-[#E2E5F0] bg-white px-2 py-1 font-bold"
                      >
                        {extraMinuteClose.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                      <select
                        aria-label={`${day.dayName} close AM/PM`}
                        value={closeParts.period}
                        onChange={(e) =>
                          updateDay(day.dayOfWeek, {
                            closesAt: to24From12(closeParts.hour12, closeParts.minute, e.target.value as 'AM' | 'PM'),
                          })
                        }
                        className="rounded-lg border border-[#E2E5F0] bg-white px-2 py-1 font-extrabold text-[#4B3ED4]"
                      >
                        <option value="AM">AM</option>
                        <option value="PM">PM</option>
                      </select>
                    </div>
                  </div>

                  <span
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                      day.isActive ? 'bg-[#EFEFEF] text-[#141D38]' : 'bg-[#FEE2E2] text-[#DC2626]'
                    }`}
                  >
                    {day.isActive ? formatOperatingWindowBadge(day.opensAt, day.closesAt) : 'Closed'}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {hoursNotice ? (
              <p className="text-xs font-bold text-[#15803D] flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> {hoursNotice}
              </p>
            ) : (
              <span className="text-[11px] text-[#646E88]">Changes sync live with customer storefront &amp; checkout validation.</span>
            )}
            <NbButton
              type="button"
              onClick={() => {
                props.onSaveWeeklyHours(props.weeklyHours);
                setHoursNotice('Weekly operating hours saved (IST).');
              }}
            >
              Save Operating Hours
            </NbButton>
          </div>
        </div>
      </section>
      <section className="rounded-2xl border border-[#E2E5F0] bg-white p-6 shadow-xs space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-black text-[#141D38] flex items-center gap-1.5">
              <IndianRupee className="h-4 w-4 text-[#4B3ED4]" /> Checkout Charges Settings
            </h3>
            <p className="text-[#646E88] mt-0.5">
              Configure the only two charges applied at checkout: Delivery Charges and Processing Fee (₹0 Taxes).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] px-2.5 py-1 font-extrabold text-[#15803D]">
              Current Delivery: {formatInrPaise(props.deliveryFeePaise)}
            </span>
            <span className="rounded-lg bg-[#EEEDFC] border border-[#C7C3F6] px-2.5 py-1 font-extrabold text-[#4B3ED4]">
              Current Processing: {formatInrPaise(props.processingFeePaise)}
            </span>
            <span className="rounded-lg bg-[#F3F4F6] px-2.5 py-1 font-extrabold text-[#374151]">
              Taxes: ₹0.00
            </span>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
          <div>
            <label htmlFor="settings-delivery-fee" className="block font-bold mb-1">
              Delivery Charges (₹)
            </label>
            <input
              id="settings-delivery-fee"
              type="number"
              min="0"
              step="1"
              value={Math.round(props.deliveryFeePaise / 100)}
              onChange={(e) => props.onChangeDeliveryFeePaise(Math.max(0, Math.round(Number(e.target.value || 0) * 100)))}
              className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-bold"
            />
          </div>
          <div>
            <label htmlFor="settings-processing-fee" className="block font-bold mb-1">
              Processing Fee (₹)
            </label>
            <input
              id="settings-processing-fee"
              type="number"
              min="0"
              step="1"
              value={Math.round(props.processingFeePaise / 100)}
              onChange={(e) => props.onChangeProcessingFeePaise(Math.max(0, Math.round(Number(e.target.value || 0) * 100)))}
              className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-bold"
            />
          </div>
          {props.onChangeMinOrderPaise && (
            <div>
              <label htmlFor="settings-min-order" className="block font-bold mb-1">
                Min Order (₹)
              </label>
              <input
                id="settings-min-order"
                type="number"
                min="0"
                step="1"
                value={Math.round((props.minOrderPaise ?? 0) / 100)}
                onChange={(e) => props.onChangeMinOrderPaise?.(Math.max(0, Math.round(Number(e.target.value || 0) * 100)))}
                className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-bold"
              />
            </div>
          )}
          <div>
            <label htmlFor="settings-commission-bps" className="block font-bold mb-1">
              Commission (bps)
            </label>
            <input
              id="settings-commission-bps"
              type="number"
              min="0"
              value={props.commissionBps}
              onChange={(e) => props.onChangeCommissionBps(Math.max(0, Number(e.target.value || 0)))}
              className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-bold"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F3F4F6]">
          <span className="font-bold text-[#15803D]">{chargesNotice ?? ''}</span>
          <NbButton
            type="button"
            onClick={() => {
              props.onSaveCharges();
              setChargesNotice(
                `Saved: Delivery ${formatInrPaise(props.deliveryFeePaise)} + Processing ${formatInrPaise(props.processingFeePaise)}`,
              );
            }}
          >
            Save Checkout Charges
          </NbButton>
        </div>
      </section>
      <section className="rounded-2xl border border-[#E2E5F0] bg-white p-6 shadow-xs space-y-4 text-xs">
        <div>
          <h3 className="font-display text-lg font-black text-[#141D38]">Dashboard Appearance &amp; Live Alerts</h3>
          <p className="text-[#646E88] mt-0.5">
            Personalize your operator workspace theme, live polling frequency, and incoming order sound chimes.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3 items-center">
          <div className="space-y-1.5">
            <p className="font-bold">Admin Theme</p>
            <div className="inline-flex rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] p-1">
              {(
                [
                  { id: 'light', label: 'Light', icon: <Sun className="h-3.5 w-3.5" /> },
                  { id: 'dark', label: 'Dark', icon: <Moon className="h-3.5 w-3.5" /> },
                  { id: 'system', label: 'System', icon: <Monitor className="h-3.5 w-3.5" /> },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => props.onChangeAdminTheme(opt.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-bold cursor-pointer ${
                    props.adminTheme === opt.id ? 'bg-[#141D38] text-white' : 'text-[#475069]'
                  }`}
                >
                  {opt.icon} {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="poll-interval" className="block font-bold">
              Live Order Feed Refresh
            </label>
            <select
              id="poll-interval"
              value={props.pollIntervalSec}
              onChange={(e) => props.onChangePollIntervalSec(Number(e.target.value))}
              className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-bold"
            >
              <option value={15}>Every 15 seconds</option>
              <option value={30}>Every 30 seconds</option>
              <option value={60}>Every 60 seconds</option>
              <option value={0}>Manual Refresh Only</option>
            </select>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-[#4B3ED4]" />
              <div>
                <p className="font-extrabold">New Order Sound</p>
                <p className="text-[11px] text-[#646E88]">Chime on unread order updates</p>
              </div>
            </div>
            <NbButton size="sm" variant={props.soundAlertsEnabled ? 'primary' : 'secondary'} onClick={props.onToggleSoundAlerts}>
              {props.soundAlertsEnabled ? 'ON' : 'OFF'}
            </NbButton>
          </div>
        </div>
      </section>
    </div>
  );
}
