'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, RotateCw, Sliders, Sparkles, Upload } from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';

const DEFAULT_PRODUCT_PRESETS = [
  { label: 'Chips', url: '/images/products/chips.svg' },
  { label: 'Cold Brew', url: '/images/products/coldbrew.svg' },
  { label: 'Maggi', url: '/images/products/maggi.svg' },
  { label: 'Wrap', url: '/images/products/wrap.svg' },
  { label: 'Chocolate', url: '/images/products/chocolate.svg' },
  { label: 'Cookies', url: '/images/products/cookies.svg' },
  { label: 'Puffs', url: '/images/products/puffs.svg' },
  { label: 'Drink', url: '/images/products/drink.svg' },
];

export const BANNER_PRESETS = [
  { label: 'Nightbite Banner 1', url: '/images/banners/banner-1.svg' },
  { label: 'Nightbite Banner 2', url: '/images/banners/banner-2.svg' },
  { label: 'Nightbite Banner 3', url: '/images/banners/banner-3.svg' },
];

export const BRAND_PRESETS = [
  { label: 'Compact Icon', url: '/images/brand/nightbite-logo-compact.svg' },
  { label: 'Horizontal Logo', url: '/images/brand/nightbite-logo-horizontal.svg' },
  { label: 'Primary Badge', url: '/images/brand/nightbite-logo-primary.svg' },
  { label: 'Original Logo JPG', url: '/images/brand/nightbite-logo.jpg' },
];

export interface ProductPhotoEditorProps {
  value: string;
  onChange: (nextImageUrl: string) => void;
  aspectPreset?: 'square' | 'banner' | 'wide';
  title?: string;
  presets?: Array<{ label: string; url: string }>;
}

/**
 * Interactive photo uploader & framing adjuster (zoom, pan X/Y, rotation, fit, background).
 * Outputs crisp WebP/PNG data URLs sized to either 1:1 (512x512) or 5:1 Banner (1200x240) / 3:1 Wide (900x300).
 */
export function ProductPhotoEditor({
  value,
  onChange,
  aspectPreset = 'square',
  title = 'Photo Upload & Framing Adjuster',
  presets = DEFAULT_PRODUCT_PRESETS,
}: ProductPhotoEditorProps) {
  const defaultAsset = presets[0]?.url ?? '/images/products/chips.svg';
  const [sourceUrl, setSourceUrl] = useState(value || defaultAsset);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [rotation, setRotation] = useState(0);
  const [fitMode, setFitMode] = useState<'contain' | 'cover'>(aspectPreset === 'banner' ? 'cover' : 'contain');
  const [bgColor, setBgColor] = useState<'#F4F5FA' | '#FFFFFF' | '#EEEDFC' | '#141D38'>('#F4F5FA');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (value && value !== sourceUrl && !value.startsWith('data:image/webp')) {
      setSourceUrl(value);
    }
  }, [value, sourceUrl]);

  const outW = aspectPreset === 'banner' ? 1200 : aspectPreset === 'wide' ? 900 : 512;
  const outH = aspectPreset === 'banner' ? 240 : aspectPreset === 'wide' ? 300 : 512;
  const aspectLabel = aspectPreset === 'banner' ? '5:1 Banner' : aspectPreset === 'wide' ? '3:1 Wide' : '1:1 Square';

  const bakeAdjustedPhoto = (
    imgSrc = sourceUrl,
    opts = { zoom, offsetX, offsetY, rotation, fitMode, bgColor },
  ) => {
    if (typeof window === 'undefined' || !imgSrc) return;
    const isUnmodifiedLocal =
      imgSrc.startsWith('/images/') &&
      opts.zoom === 1 &&
      opts.offsetX === 0 &&
      opts.offsetY === 0 &&
      opts.rotation === 0 &&
      opts.bgColor === '#F4F5FA';

    if (isUnmodifiedLocal) {
      onChange(imgSrc);
      setStatusNote('Default store asset active.');
      return;
    }

    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = opts.bgColor;
        ctx.fillRect(0, 0, outW, outH);

        const iw = img.naturalWidth || outW;
        const ih = img.naturalHeight || outH;
        const baseScale =
          opts.fitMode === 'cover' ? Math.max(outW / iw, outH / ih) : Math.min((outW * 0.88) / iw, (outH * 0.88) / ih);
        const drawW = iw * baseScale * opts.zoom;
        const drawH = ih * baseScale * opts.zoom;

        ctx.save();
        ctx.translate(outW / 2 + (opts.offsetX / 100) * (outW / 2), outH / 2 + (opts.offsetY / 100) * (outH / 2));
        ctx.rotate((opts.rotation * Math.PI) / 180);
        ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();

        const webp = canvas.toDataURL('image/webp', 0.86);
        const finalUrl = webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png');
        onChange(finalUrl);
        setStatusNote(`Adjusted ${aspectLabel} photo applied.`);
      } catch {
        onChange(imgSrc);
        setStatusNote('Saved URL directly.');
      }
    };
    img.onerror = () => {
      onChange(imgSrc);
      setStatusNote('Image URL saved.');
    };
    img.src = imgSrc;
  };

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      setSourceUrl(result);
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
      setRotation(0);
      bakeAdjustedPhoto(result, { zoom: 1, offsetX: 0, offsetY: 0, rotation: 0, fitMode, bgColor });
    };
    reader.readAsDataURL(file);
  };

  const resetAdjustments = () => {
    const baseFit = aspectPreset === 'banner' ? 'cover' : 'contain';
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    setRotation(0);
    setFitMode(baseFit);
    setBgColor('#F4F5FA');
    bakeAdjustedPhoto(sourceUrl, {
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
      rotation: 0,
      fitMode: baseFit,
      bgColor: '#F4F5FA',
    });
  };

  return (
    <div className="rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ImagePlus className="h-4 w-4 text-[#4B3ED4]" />
          <div>
            <p className="font-extrabold text-[#141D38] text-xs">{title}</p>
            <p className="text-[11px] text-[#646E88]">Upload or paste URL, adjust zoom/position/rotation, and apply.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFileUpload(e.target.files?.[0])}
          />
          <NbButton type="button" size="sm" variant="secondary" onClick={() => fileInputRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" /> Upload Photo
          </NbButton>
          <NbButton type="button" size="sm" variant="accent" onClick={() => bakeAdjustedPhoto()}>
            <Sparkles className="h-3.5 w-3.5" /> Apply Photo
          </NbButton>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-12 items-start">
        <div className={aspectPreset === 'banner' ? 'md:col-span-5 space-y-2' : 'md:col-span-4 space-y-2'}>
          <div
            className={`relative mx-auto overflow-hidden rounded-2xl border border-[#E2E5F0] flex items-center justify-center shadow-xs ${
              aspectPreset === 'banner'
                ? 'aspect-[5/1] w-full'
                : aspectPreset === 'wide'
                ? 'aspect-[3/1] w-full'
                : 'aspect-square w-full max-w-[200px]'
            }`}
            style={{ backgroundColor: bgColor }}
          >
            <img
              src={sourceUrl}
              alt="Adjusted preview"
              className={`max-h-full max-w-full transition-transform duration-100 select-none ${
                fitMode === 'cover' ? 'h-full w-full object-cover' : 'h-[86%] w-[86%] object-contain'
              }`}
              style={{
                transform: `translate(${offsetX}%, ${offsetY}%) scale(${zoom}) rotate(${rotation}deg)`,
              }}
            />
          </div>
          <p className="text-center text-[10px] font-semibold text-[#646E88]">Live Preview ({aspectLabel})</p>
        </div>

        <div className={aspectPreset === 'banner' ? 'md:col-span-7 space-y-3 text-xs' : 'md:col-span-8 space-y-3 text-xs'}>
          <div>
            <label className="block font-bold mb-1 text-[#141D38]">Photo URL or Data URI</label>
            <input
              value={sourceUrl.startsWith('data:') ? '(Uploaded Local Photo Ready)' : sourceUrl}
              onChange={(e) => {
                const v = e.target.value;
                if (v.startsWith('(Uploaded')) return;
                setSourceUrl(v);
                onChange(v);
              }}
              placeholder="https://... or /images/..."
              className="w-full rounded-xl border border-[#E2E5F0] bg-white px-3 py-2 font-mono text-[11px]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {presets.map((preset) => (
              <button
                key={preset.url}
                type="button"
                onClick={() => {
                  setSourceUrl(preset.url);
                  setZoom(1);
                  setOffsetX(0);
                  setOffsetY(0);
                  setRotation(0);
                  onChange(preset.url);
                  setStatusNote(`Selected preset: ${preset.label}`);
                }}
                className={`rounded-lg border px-2 py-1 text-[10px] font-bold cursor-pointer ${
                  sourceUrl === preset.url
                    ? 'border-[#141D38] bg-[#141D38] text-white'
                    : 'border-[#E2E5F0] bg-white text-[#475069] hover:border-[#4B3ED4]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-3 rounded-xl border border-[#E2E5F0] bg-white p-3">
            <div>
              <div className="flex justify-between font-bold mb-1">
                <span className="flex items-center gap-1"><Sliders className="h-3 w-3 text-[#4B3ED4]" /> Zoom</span>
                <span>{Math.round(zoom * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.6"
                max="2.5"
                step="0.05"
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-full accent-[#4B3ED4]"
              />
            </div>
            <div>
              <div className="flex justify-between font-bold mb-1">
                <span>Move X</span>
                <span>{offsetX}%</span>
              </div>
              <input
                type="range"
                min="-50"
                max="50"
                step="2"
                value={offsetX}
                onChange={(e) => setOffsetX(Number(e.target.value))}
                className="w-full accent-[#4B3ED4]"
              />
            </div>
            <div>
              <div className="flex justify-between font-bold mb-1">
                <span>Move Y</span>
                <span>{offsetY}%</span>
              </div>
              <input
                type="range"
                min="-50"
                max="50"
                step="2"
                value={offsetY}
                onChange={(e) => setOffsetY(Number(e.target.value))}
                className="w-full accent-[#4B3ED4]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E5F0] bg-white px-2.5 py-1.5 font-bold cursor-pointer hover:bg-[#F4F5FA]"
            >
              <RotateCw className="h-3.5 w-3.5" /> Rotate ({rotation}°)
            </button>
            <button
              type="button"
              onClick={() => setFitMode((m) => (m === 'contain' ? 'cover' : 'contain'))}
              className="rounded-lg border border-[#E2E5F0] bg-white px-2.5 py-1.5 font-bold cursor-pointer hover:bg-[#F4F5FA]"
            >
              Fit: {fitMode === 'contain' ? 'Contain' : 'Fill Frame'}
            </button>
            {(['#F4F5FA', '#FFFFFF', '#EEEDFC', '#141D38'] as const).map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Background ${hex}`}
                onClick={() => setBgColor(hex)}
                className={`h-6 w-6 rounded-full border cursor-pointer ${
                  bgColor === hex ? 'ring-2 ring-[#4B3ED4] border-[#141D38]' : 'border-[#D1D5DB]'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
            <button
              type="button"
              onClick={resetAdjustments}
              className="ml-auto text-[11px] font-bold text-[#646E88] hover:text-[#141D38] underline cursor-pointer"
            >
              Reset framing
            </button>
          </div>
          {statusNote && <p className="text-[11px] font-bold text-[#15803D]">{statusNote}</p>}
        </div>
      </div>
    </div>
  );
}
