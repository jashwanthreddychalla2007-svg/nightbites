import type { MetadataRoute } from 'next';

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://nightbite-ashen.vercel.app';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = BASE_URL.replace(/\/$/, '');
  const routes = [
    '',
    '/snacks',
    '/fresh-meals',
    '/browse',
    '/categories',
    '/offers',
    '/about',
    '/contact',
    '/faq',
    '/service-areas',
    '/privacy-policy',
    '/terms-and-conditions',
    '/account-deletion',
  ];
  return routes.map((r) => ({
    url: `${base}${r}`,
    lastModified: new Date('2026-12-13'),
  }));
}
