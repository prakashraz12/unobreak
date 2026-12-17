'use client';

import { useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import { useLottie } from '../../../hooks/use-lottie';

// Keep the chat payload readable by clients without the animation files.
export const reactions = [
  {
    text: '😂',
    label: 'Laughing',
    load: () => import('../../../assets/json/haha-emoji.json'),
  },
  {
    text: '😭',
    label: 'Crying',
    load: () => import('../../../assets/json/crying-emoji.json'),
  },
  {
    text: '😡',
    label: 'Angry',
    load: () => import('../../../assets/json/angry-emoji.json'),
  },
  {
    text: '😮',
    label: 'Shocked',
    load: () => import('../../../assets/json/shocked-emoji.json'),
  },
  {
    text: '😍',
    label: 'Love',
    load: () => import('../../../assets/json/love-emoji.json'),
  },
  {
    text: '😎',
    label: 'Cool',
    load: () => import('../../../assets/json/cool-emoji.json'),
  },
  {
    text: '😅',
    label: 'Nervous',
    load: () => import('../../../assets/json/nervous-emoji.json'),
  },
  {
    text: '😉',
    label: 'Wink',
    load: () => import('../../../assets/json/wink-emoji.json'),
  },
];

type Reaction = (typeof reactions)[number];

function EmojiAnimation({
  reaction,
  play,
}: {
  reaction: Reaction;
  play: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLottie(ref, reaction.load, { autoplay: play, loop: play });
  return <div ref={ref} aria-hidden="true" className="size-full" />;
}

export function EmojiReaction({ reaction }: { reaction: Reaction }) {
  const reduced = useReducedMotion();
  return (
    <EmojiAnimation
      key={reaction.text + reduced}
      reaction={reaction}
      play={!reduced}
    />
  );
}
