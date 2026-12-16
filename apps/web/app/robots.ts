import type { MetadataRoute } from 'next';
import { SITE_URL } from '../lib/site';

// App screens (/play, /menu, /auth, …) are kept out of search results with a
// noindex meta tag instead of a Disallow rule: a disallowed page can't be
// crawled, so its noindex is never seen and shared links can still be indexed.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/' },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
