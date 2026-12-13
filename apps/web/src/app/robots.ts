import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/browse', '/categories', '/privacy-policy', '/terms-and-conditions', '/account-deletion'],
        disallow: ['/owner', '/dashboard', '/account/', '/checkout', '/orders/', '/cart', '/api/'],
      },
    ],
    sitemap: 'https://nightbite.example/sitemap.xml',
  };
}
