import type { MetadataRoute } from 'next';

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://nightbite-ashen.vercel.app';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/snacks',
          '/fresh-meals',
          '/browse',
          '/categories',
          '/privacy-policy',
          '/terms-and-conditions',
          '/account-deletion',
        ],
        disallow: ['/owner', '/dashboard', '/account/', '/checkout', '/orders/', '/cart', '/api/'],
      },
    ],
    sitemap: `${BASE_URL.replace(/\/$/, '')}/sitemap.xml`,
  };
}
