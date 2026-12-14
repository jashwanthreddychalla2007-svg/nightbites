import type { Paise, SupportedLocale } from '@nightbite/domain-types';

export function formatInrPaise(paise: Paise): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export const MESSAGES = {
  'en-IN': {
    brandName: 'NIGHTBITE',
    tagline: 'EVERY CRAVING. ONE PLACE.',
    pilotNotice: 'Proposed Pilot: LPU — BH13 (6:30 PM – 10:30 PM IST). Subject to university approval.',
    addToCart: 'Add to cart',
    checkout: 'Proceed to checkout',
    searchPlaceholder: 'Search snacks or meals...',
    searchSubmit: 'Search',
    deliveryTo: 'Delivering to',
    themeMidnight: 'Midnight Premium',
    themeModern: 'Modern Commerce',
    themeSystem: 'Follow System',
  },
  'hi-IN': {
    brandName: 'NIGHTBITE',
    tagline: 'हर क्रेविंग। एक जगह।',
    pilotNotice: 'प्रस्तावित पायलट: LPU — BH13 (शाम 6:30 – रात 10:30 IST)। विश्वविद्यालय अनुमति के अधीन।',
    addToCart: 'कार्ट में जोड़ें',
    checkout: 'चेकआउट करें',
    searchPlaceholder: 'चिप्स, कोल्ड कॉफ़ी, मैगी, रैप खोजें...',
    searchSubmit: 'खोजें',
    deliveryTo: 'डिलीवरी स्थान',
    themeMidnight: 'मिडनाइट प्रीमियम',
    themeModern: 'मॉडर्न कॉमर्स',
    themeSystem: 'सिस्टम अनुसार',
  },
  'te-IN': {
    brandName: 'NIGHTBITE',
    tagline: 'ప్రతి క్రేవింగ్. ఒకే చోట.',
    pilotNotice: 'ప్రతిపాదిత పైలట్: LPU — BH13 (సాయంత్రం 6:30 – రాత్రి 10:30 IST).',
    addToCart: 'కార్ట్‌లో చేర్చండి',
    checkout: 'చెకౌట్ చేయండి',
    searchPlaceholder: 'చిప్స్, కోల్డ్ కాఫీ, మ్యాగీ వెతకండి...',
    searchSubmit: 'వెతకండి',
    deliveryTo: 'డెలివరీ ప్రదేశం',
    themeMidnight: 'మిడ్‌నైట్ ప్రీమియం',
    themeModern: 'మాడర్న్ కామర్స్',
    themeSystem: 'సిస్టమ్ ప్రకారం',
  },
  'pa-IN': {
    brandName: 'NIGHTBITE',
    tagline: 'ਹਰ ਕ੍ਰੇਵਿੰਗ। ਇੱਕ ਥਾਂ।',
    pilotNotice: 'ਪ੍ਰਸਤਾਵਿਤ ਪਾਇਲਟ: LPU — BH13 (ਸ਼ਾਮ 6:30 – ਰਾਤ 10:30 IST)।',
    addToCart: 'ਕਾਰਟ ਵਿੱਚ ਪਾਓ',
    checkout: 'ਚੈੱਕਆਊਟ ਕਰੋ',
    searchPlaceholder: 'ਚਿਪਸ, ਕੋਲਡ ਕੌਫੀ, ਮੈਗੀ, ਰੈਪ ਖੋਜੋ...',
    searchSubmit: 'ਖੋਜੋ',
    deliveryTo: 'ਡਿਲੀਵਰੀ ਸਥਾਨ',
    themeMidnight: 'ਮਿਡਨਾਈਟ ਪ੍ਰੀਮੀਅਮ',
    themeModern: 'ਮਾਡਰਨ ਕਾਮਰਸ',
    themeSystem: 'ਸਿਸਟਮ ਅਨੁਸਾਰ',
  },
} as const satisfies Record<SupportedLocale, Record<string, string>>;

export function t(locale: SupportedLocale, key: keyof (typeof MESSAGES)['en-IN']): string {
  return MESSAGES[locale][key] ?? MESSAGES['en-IN'][key];
}

/**
 * Formats Block + Room cleanly (e.g., Block 'A' + Room '202' -> 'Room A 202',
 * avoiding duplication if input already starts with the block code or 'Room').
 */
export function formatRoomLabel(params: {
  blockCode?: string | null | undefined;
  roomNumber?: string | null | undefined;
}): string {
  const rawBlock = (params.blockCode ?? '').trim().toUpperCase();
  const blockClean = rawBlock.replace(/^BLOCK\s+/i, '').trim();
  const rawRoom = (params.roomNumber ?? '').trim().replace(/\s+/g, ' ');
  const roomStripped = rawRoom.replace(/^(ROOM|RM)\s+/i, '').trim();

  if (!roomStripped) {
    return blockClean ? `Block ${blockClean}` : '';
  }

  if (/^(GATE|COUNTER|PENDING|LOBBY)$/i.test(roomStripped)) {
    return blockClean ? `Block ${blockClean} · ${roomStripped}` : roomStripped;
  }

  if (!blockClean) {
    return `Room ${roomStripped}`;
  }

  const blockEscaped = blockClean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const dupPrefixRegex = new RegExp(`^${blockEscaped}(?:\\s*[-/\\s]\\s*|(?=\\d))(.+)$`, 'i');
  const dupMatch = roomStripped.match(dupPrefixRegex);
  if (dupMatch?.[1]) {
    return `Room ${blockClean} ${dupMatch[1].trim()}`;
  }
  if (roomStripped.toUpperCase() === blockClean) {
    return `Block ${blockClean}`;
  }

  return `Room ${blockClean} ${roomStripped}`;
}

/**
 * Formats full Hostel + Block + Room display label cleanly:
 * (hostel='BH13', block='A', room='202') => 'BH13 · Room A 202'
 */
export function formatHostelRoomAddress(params: {
  hostelCode?: string | null | undefined;
  blockCode?: string | null | undefined;
  roomNumber?: string | null | undefined;
  emptyRoomLabel?: string | undefined;
}): string {
  const hostel = (params.hostelCode ?? '').trim().toUpperCase();
  const roomPart = formatRoomLabel({ blockCode: params.blockCode, roomNumber: params.roomNumber });
  const hasRoom = Boolean((params.roomNumber ?? '').trim());
  const parts = [hostel, roomPart].filter(Boolean);
  if (!hasRoom && params.emptyRoomLabel) {
    parts.push(params.emptyRoomLabel);
  }
  return parts.join(' · ');
}
