'use client';

import { useEffect, useRef, type RefObject } from 'react';
import type { AnimationItem } from 'lottie-web';

/**
 * Mounts a Lottie animation (svg renderer, light player) into `container`
 * once the player and the JSON have loaded. Both load lazily so neither
 * ends up in the first-paint bundle.
 */
export const useLottie = (
  container: RefObject<HTMLDivElement | null>,
  loadData: () => Promise<{ default: unknown }>,
  {
    loop = false,
    autoplay = false,
    onComplete,
  }: {
    loop?: boolean;
    autoplay?: boolean;
    onComplete?: () => void;
  } = {},
) => {
  const animRef = useRef<AnimationItem | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      import('lottie-web/build/player/lottie_light'),
      loadData(),
    ]).then(([{ default: lottie }, { default: data }]) => {
      if (cancelled || !container.current) return;
      const anim = lottie.loadAnimation({
        container: container.current,
        renderer: 'svg',
        loop,
        autoplay,
        // lottie mutates the data it is given — hand it a copy.
        animationData: structuredClone(data),
      });
      anim.addEventListener('complete', () => onCompleteRef.current?.());
      animRef.current = anim;
    });
    return () => {
      cancelled = true;
      animRef.current?.destroy();
      animRef.current = null;
    };
    // Mount-once: the loader and options are fixed for a component's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return animRef;
};
