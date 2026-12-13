import React from 'react';
import { LegalDocumentView } from '@/components/LegalDocumentView';

export default function AccessibilityStatementPage() {
  return (
    <LegalDocumentView
      title="Accessibility Statement (WCAG 2.2 Level AA)"
      sections={[
        { heading: 'Conformance Target', body: 'NIGHTBITE targets Web Content Accessibility Guidelines (WCAG) 2.2 Level AA across the Quick-Commerce Light web storefront, staff portals, and Android TalkBack accessibility with >= 48×48dp touch targets.' },
        { heading: 'Implemented Controls', body: 'Semantic landmarks and headings, high-contrast button ink pairings (>= 6.5:1), visible focus indicators, reduced-motion media query support, and non-color-only dietary/status labels.' },
        { heading: 'Feedback', body: 'Report accessibility barriers at support@nightbite.example.' },
      ]}
    />
  );
}
