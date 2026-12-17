'use client';

import { useEffect, useRef, useState } from 'react';
import type { AnimationItem } from 'lottie-web';
import { SOUNDS } from '../../assets/export';

/**
 * Center-table "UNO!" prism burst. Bump `burstKey` to fire it: the Lottie
 * and the UNO sound start on the same tick (the animation waits for the
 * audio to actually begin playing, so a slow sound load can't leave them
 * out of step). Muted or blocked audio just plays the animation.
 */
const UnoBurst = ({
  burstKey,
  muted,
  volume = 1,
}: {
  burstKey: number;
  muted: boolean;
  volume?: number;
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<AnimationItem | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [visible, setVisible] = useState(false);

  // Load the player and animation once, off the critical path; preload the
  // sound so the first burst doesn't wait on the network.
  useEffect(() => {
    let cancelled = false;
    audioRef.current = Object.assign(new Audio(SOUNDS.uno), {
      preload: 'auto',
    });
    void Promise.all([
      import('lottie-web/build/player/lottie_light'),
      import('../../assets/json/uno-prism-burst.json'),
    ]).then(([{ default: lottie }, { default: data }]) => {
      if (cancelled || !containerRef.current) return;
      const anim = lottie.loadAnimation({
        container: containerRef.current,
        renderer: 'svg',
        loop: false,
        autoplay: false,
        // lottie mutates the data it is given — hand it a copy.
        animationData: structuredClone(data),
      });
      anim.addEventListener('complete', () => setVisible(false));
      animRef.current = anim;
    });
    return () => {
      cancelled = true;
      animRef.current?.destroy();
      animRef.current = null;
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (burstKey === 0) return;
    const anim = animRef.current;
    const audio = audioRef.current;
    const startAnim = () => {
      setVisible(true);
      anim?.goToAndPlay(0, true);
    };
    if (muted || !audio) {
      startAnim();
      return;
    }
    audio.pause();
    audio.currentTime = 0;
    audio.volume = volume;
    let started = false;
    const onPlaying = () => {
      if (started) return;
      started = true;
      startAnim();
    };
    audio.addEventListener('playing', onPlaying, { once: true });
    void audio.play().catch(onPlaying);
    // Never let a stalled sound swallow the animation.
    const fallback = setTimeout(onPlaying, 250);
    return () => {
      clearTimeout(fallback);
      audio.removeEventListener('playing', onPlaying);
    };
  }, [burstKey]);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-40 flex items-center justify-center transition-opacity duration-150 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div ref={containerRef} className="aspect-square w-[min(46vh,38vw)]" />
    </div>
  );
};

export default UnoBurst;
