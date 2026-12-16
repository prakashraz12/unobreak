import { ImageResponse } from 'next/og';
import { BrandCanvas, logoDataUri } from '../lib/brand-image';

export const size = { width: 512, height: 512 };
export const contentType = 'image/png';

export default async function Icon() {
  return new ImageResponse(
    <BrandCanvas logo={await logoDataUri()} logoWidth={500} />,
    size,
  );
}
