import Link from 'next/link';
import { CONTACT_EMAIL } from '../../lib/site';

/** "email us at …" when a support address is configured, else the contact page. */
export default function ContactLine() {
  if (CONTACT_EMAIL) {
    return <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
  }
  return <Link href="/contact">our contact page</Link>;
}
