'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, RotateCw, Sliders, Sparkles, Upload } from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';

const PRESET_IMAGES = [
  { label: 'Chips', url: '/images/products/chips.svg' },
  { label: 'Cold Brew', url: '/images/products/coldbrew.svg' },
  { label: 'Maggi', url: '/images/products/maggi.svg' },
  { label: 'Wrap', url: '/images/products/wrap.svg' },
  { label: 'Chocolate', url: '/images/products/chocolate.svg' },
  { label: 'Cookies', url: '/images/products/cookies.svg' },
  { label: 'Puffs', url: '/images/products/puffs.svg' },
  { label: 'Drink', url: '/images/products/drink.svg' },
];

export interface ProductPhotoEditorProps {
  value: string;
  onChange: (nextImageUrl: string) => void;
}

/**
 * Interactive product photo uploader & crop/zoom/pan/rotation adjuster.
 * Bakes adjustments to a crisp 512x512 WebP/PNG data URL matching storefront product cards.
 */
export function ProductPhotoEditor({ value, onChange }: ProductPhotoEditorProps) {
  const [sourceUrl, setSourceUrl] = useState(value || '/images/products/chips.svg');
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [rotation, setRotation] = useState(0);
  const [fitMode, setFitMode] = useState<'contain' | 'cover'>('contain');
  const [bgColor, setBgColor] = useState<'#F4F5FA' | '#FFFFFF' | '#EEEDFC'>('#F4F5FA');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (value && value !== sourceUrl && !value.startsWith('data:image/webp')) {
      setSourceUrl(value);
    }
  }, [value, sourceUrl]);

  const bakeAdjustedPhoto = (
    imgSrc = sourceUrl,
    opts = { zoom, offsetX, offsetY, rotation, fitMode, bgColor },
  ) => {
    if (typeof window === 'undefined' || !imgSrc) return;
    const isUnmodifiedPreset =
      imgSrc.startsWith('/images/') &&
      opts.zoom === 1 &&
      opts.offsetX === 0 &&
      opts.offsetY === 0 &&
      opts.rotation === 0 &&
      opts.fitMode === 'contain' &&
      opts.bgColor === '#F4F5FA';

    if (isUnmodifiedPreset) {
      onChange(imgSrc);
      setStatusNote('Using default crisp store asset.');
      return;
    }

    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 512;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = opts.bgColor;
        ctx.fillRect(0, 0, size, size);

        const iw = img.naturalWidth || size;
        const ih = img.naturalHeight || size;
        const baseScale =
          opts.fitMode === 'cover' ? Math.max(size / iw, size / ih) : Math.min((size * 0.86) / iw, (size * 0.86) / ih);
        const drawW = iw * baseScale * opts.zoom;
        const drawH = ih * baseScale * opts.zoom;

        ctx.save();
        ctx.translate(size / 2 + (opts.offsetX / 100) * (size / 2), size / 2 + (opts.offsetY / 100) * (size / 2));
        ctx.rotate((opts.rotation * Math.PI) / 180);
        ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();

        const webp = canvas.toDataURL('image/webp', 0.86);
        const finalUrl = webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png');
        onChange(finalUrl);
        setStatusNote('Adjusted 1:1 photo applied to product.');
      } catch {
        onChange(imgSrc);
        setStatusNote('Saved image URL directly (external host restricts pixel crop).');
      }
    };
    img.onerror = () => {
      onChange(imgSrc);
      setStatusNote('Image URL set (preview failed to load from source).');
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
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    setRotation(0);
    setFitMode('contain');
    setBgColor('#F4F5FA');
    bakeAdjustedPhoto(sourceUrl, {
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
      rotation: 0,
      fitMode: 'contain',
      bgColor: '#F4F5FA',
    });
  };

  return (
    <div className="rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ImagePlus className="h-4 w-4 text-[#4B3ED4]" />
          <div>
            <p className="font-extrabold text-[#141D38] text-xs">Product Photo Upload &amp; Framing Adjuster</p>
            <p className="text-[11px] text-[#646E88]">Upload photo or URL, adjust zoom/position/rotation, then apply to card.</p>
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
        {/* Live 1:1 Store Card Preview */}
        <div className="md:col-span-4 space-y-2">
          <div
            className="relative aspect-square w-full max-w-[210px] mx-auto overflow-hidden rounded-2xl border border-[#E2E5F0] flex items-center justify-center shadow-xs"
            style={{ backgroundColor: bgColor }}
          >
            <img
              src={sourceUrl}
              alt="Product photo preview"
              className={`max-h-full max-w-full transition-transform duration-100 select-none ${
                fitMode === 'cover' ? 'h-full w-full object-cover' : 'h-[86%] w-[86%] object-contain'
              }`}
              style={{
                transform: `translate(${offsetX}%, ${offsetY}%) scale(${zoom}) rotate(${rotation}deg)`,
              }}
            />
          </div>
          <p className="text-center text-[10px] font-semibold text-[#646E88]">Live Storefront Card Preview (1:1)</p>
        </div>

        {/* Sliders & Presets */}
        <div className="md:col-span-8 space-y-3 text-xs">
          <div>
            <label htmlFor="photo-url-input" className="block font-bold mb-1 text-[#141D38]">
              Photo URL or Data URI
            </label>
            <input
              id="photo-url-input"
              value={sourceUrl.startsWith('data:') ? '(Uploaded Local Photo Ready)' : sourceUrl}
              onChange={(e) => {
                const v = e.target.value;
                if (v.startsWith('(Uploaded')) return;
                setSourceUrl(v);
                onChange(v);
              }}
              placeholder="https://... or /images/products/chips.svg"
              className="w-full rounded-xl border border-[#E2E5F0] bg-white px-3 py-2 font-mono text-[11px]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PRESET_IMAGES.map((preset) => (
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
                    : 'border-[#E2E5F0] bg-white text-[#475069] hover:border-[#141D38]'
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
                min="0.7"
                max="2.5"
                step="0.05"
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-full accent-[#FF6B00]"
              />
            </div>
            <div>
              <div className="flex justify-between font-bold mb-1">
                <span>Move Left / Right</span>
                <span>{offsetX}%</span>
              </div>
              <input
                type="range"
                min="-50"
                max="50"
                step="2"
                value={offsetX}
                onChange={(e) => setOffsetX(Number(e.target.value))}
                className="w-full accent-[#FF6B00]"
              />
            </div>
            <div>
              <div className="flex justify-between font-bold mb-1">
                <span>Move Up / Down</span>
                <span>{offsetY}%</span>
              </div>
              <input
                type="range"
                min="-50"
                max="50"
                step="2"
                value={offsetY}
                onChange={(e) => setOffsetY(Number(e.target.value))}
                className="w-full accent-[#FF6B00]"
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
              Fit: {fitMode === 'contain' ? 'Whole Item' : 'Fill Frame'}
            </button>
            {(['#F4F5FA', '#FFFFFF', '#EEEDFC'] as const).map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Background ${hex}`}
                onClick={() => setBgColor(hex)}
                className={`h-6 w-6 rounded-full border cursor-pointer ${
                  bgColor === hex ? 'ring-2 ring-[#FF6B00] border-[#141D38]' : 'border-[#D1D5DB]'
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
