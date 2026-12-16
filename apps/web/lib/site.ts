const envSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;

// A production build without the public URL would point canonical tags,
// Open Graph URLs and the sitemap at localhost, so fail it loudly instead.
if (!envSiteUrl && process.env.NODE_ENV === 'production') {
  throw new Error(
    'NEXT_PUBLIC_SITE_URL must be set for production builds (e.g. https://unobreak.example).',
  );
}

export const SITE_URL = (envSiteUrl ?? 'http://localhost:3000').replace(
  /\/+$/,
  '',
);

export const SITE_NAME = 'UnoBreak';

/** Support address shown on /contact and in the legal pages. */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? '';
