import type { Metadata } from 'next';
import LandingHero from '../components/landing/hero';
import LandingManifesto from '../components/landing/manifesto';
import LandingWorld from '../components/landing/world';
import LandingFaqs, { FAQS } from '../components/landing/faqs';
import LandingFooter from '../components/landing/footer';
import BotDemo from '../components/landing/bot-demo';
import { SITE_NAME, SITE_URL } from '../lib/site';

export const metadata: Metadata = {
  title: 'UnoBreak — Play UNO Online with Friends',
  description:
    'Play UNO online free on UnoBreak. Jump into solo matches vs bots, 1v1 duels, 2v2 team battles, or private rooms with friends — right in your browser.',
  alternates: { canonical: '/' },
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/icon`,
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: SITE_NAME,
      url: SITE_URL,
      publisher: { '@id': `${SITE_URL}/#organization` },
    },
    {
      '@type': 'VideoGame',
      name: SITE_NAME,
      url: SITE_URL,
      image: `${SITE_URL}/opengraph-image`,
      description:
        'The classic card game, reimagined. Play UNO online free: solo vs bots, 1v1 duels, 2v2 teams, or private rooms with friends.',
      genre: ['Card game', 'Multiplayer'],
      gamePlatform: 'Web browser',
      applicationCategory: 'Game',
      operatingSystem: 'Any',
      playMode: ['SinglePlayer', 'MultiPlayer'],
      publisher: { '@id': `${SITE_URL}/#organization` },
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
    },
    {
      '@type': 'FAQPage',
      mainEntity: FAQS.map((faq) => ({
        '@type': 'Question',
        name: faq.q,
        acceptedAnswer: { '@type': 'Answer', text: faq.a },
      })),
    },
  ],
};

export default async function Landing({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  if (
    process.env.NODE_ENV === 'development' &&
    (await searchParams).preview === 'draw'
  ) {
    const { default: Preview } = await import('./draw-preview');
    return <Preview />;
  }
  return (
    <div className="w-full">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <LandingHero />
      <LandingManifesto />
      <LandingWorld />

      <section className="relative w-full bg-[#cdeef9] px-6 pb-20 pt-6 sm:px-10">
        <div className="mx-auto max-w-6xl">
          <BotDemo />
        </div>
      </section>

      <LandingFaqs />
      <LandingFooter />
    </div>
  );
}
