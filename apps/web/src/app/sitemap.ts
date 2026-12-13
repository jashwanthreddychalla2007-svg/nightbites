import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = 'https://nightbite.example';
  const routes = ['', '/snacks', '/fresh-meals', '/browse', '/categories', '/offers', '/about', '/contact', '/faq', '/service-areas', '/privacy-policy', '/terms-and-conditions', '/account-deletion'];
  return routes.map((r) => ({
    url: `${base}${r}`,
    lastModified: new Date('2026-12-11'),
  }));
}
