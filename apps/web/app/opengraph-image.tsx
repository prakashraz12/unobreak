import { ImageResponse } from 'next/og';
import { BrandCanvas, logoDataUri } from '../lib/brand-image';

export const alt = 'UnoBreak — play UNO online with friends';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function OpenGraphImage() {
  return new ImageResponse(
    <BrandCanvas logo={await logoDataUri()} logoWidth={860} />,
    size,
  );
}
