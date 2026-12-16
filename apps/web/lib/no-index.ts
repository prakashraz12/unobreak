import type { Metadata } from 'next';

/**
 * For app screens (game tables, lobbies, sign-in) that have no value in
 * search results. Search engines must be allowed to crawl these pages, so
 * they are not blocked in robots.txt; otherwise they never see this tag.
 */
export const noIndex: Metadata = {
  robots: { index: false, follow: false },
};
