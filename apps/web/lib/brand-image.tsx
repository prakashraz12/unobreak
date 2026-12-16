import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const BACKGROUND =
  'radial-gradient(circle at 50% 45%, #4a2a8c 0%, #1d1240 55%, #0b0818 100%)';

/** The UnoBreak logo (1536×1024, transparent) as a data URI for ImageResponse. */
export async function logoDataUri() {
  const png = await readFile(
    join(process.cwd(), 'assets/logo/icon-source.png'),
  );
  return `data:image/png;base64,${png.toString('base64')}`;
}

/** The logo centered on the brand background, scaled to `logoWidth`. */
export function BrandCanvas({
  logo,
  logoWidth,
}: {
  logo: string;
  logoWidth: number;
}) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundImage: BACKGROUND,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse needs a plain img */}
      <img
        src={logo}
        width={logoWidth}
        height={Math.round((logoWidth * 1024) / 1536)}
        alt=""
      />
    </div>
  );
}
