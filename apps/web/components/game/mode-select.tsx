'use client';

import { type ReactNode } from 'react';
import Image from 'next/image';
import { motion, useReducedMotion, type Variants } from 'framer-motion';
import ModeCard from './mode-card';
import classicMode from '../../assets/menu/classicmode.png';
import duel1v1 from '../../assets/menu/1v1.png';
import soloPlay from '../../assets/menu/solo-play.png';
import playWithFriends from '../../assets/menu/playwithfriends.png';

const VsComputerFace = () => (
  <div className="relative size-full">
    <Image
      src={classicMode}
      alt=""
      fill
      sizes="(max-width: 768px) 180px, 270px"
      className="object-cover"
      draggable={false}
    />
  </div>
);

const SoloFace = () => (
  <div className="relative size-full">
    <Image
      src={soloPlay}
      alt=""
      fill
      sizes="(max-width: 768px) 180px, 270px"
      className="object-cover"
      draggable={false}
    />
  </div>
);

const FriendsFace = () => (
  <div className="relative size-full">
    <Image
      src={playWithFriends}
      alt=""
      fill
      sizes="(max-width: 768px) 180px, 270px"
      className="object-cover"
      draggable={false}
    />
  </div>
);

const DuelFace = () => (
  <div className="relative size-full">
    <Image
      src={duel1v1}
      alt=""
      fill
      sizes="(max-width: 768px) 140px, 210px"
      className="object-cover"
      draggable={false}
    />
  </div>
);

/** Drawn face (no art asset yet): trophy over a mini bracket. */
const TournamentFace = () => (
  <div className="relative size-full rounded-[12px] border-[5px] border-[#6b2f00] bg-[radial-gradient(80%_70%_at_50%_30%,#fff48a_0%,#ffd61f_45%,#f5a300_100%)]">
    <svg
      viewBox="0 0 120 180"
      className="absolute inset-0 size-full"
      aria-hidden="true"
    >
      <g
        fill="none"
        stroke="#6b2f00"
        strokeWidth={4}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M14 112 H34 V136 H14 M34 124 H52" />
        <path d="M106 112 H86 V136 H106 M86 124 H68" />
      </g>
      <rect
        x={52}
        y={116}
        width={16}
        height={16}
        rx={3}
        fill="#e3202b"
        stroke="#6b2f00"
        strokeWidth={3}
      />
      <g stroke="#6b2f00" strokeWidth={4} strokeLinejoin="round">
        <path d="M38 30 H82 V48 A22 22 0 0 1 38 48 Z" fill="#fff48a" />
        <path
          d="M38 36 H26 V42 A12 12 0 0 0 40 56 M82 36 H94 V42 A12 12 0 0 1 80 56"
          fill="none"
        />
        <path d="M54 70 H66 V82 H54 Z" fill="#ffd61f" />
        <path d="M44 82 H76 V92 H44 Z" fill="#f5a300" />
      </g>
      <path
        d="M60 36 l3 6 6 1 -4.5 4.3 1 6.2 -5.5 -3 -5.5 3 1 -6.2 -4.5 -4.3 6 -1 z"
        fill="#e3202b"
      />
    </svg>
  </div>
);

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 60, rotate: -6 },
  show: (i: number) => ({
    opacity: 1,
    y: 0,
    rotate: 0,
    transition: {
      delay: 0.08 * i,
      type: 'spring',
      stiffness: 260,
      damping: 20,
    },
  }),
};

interface ModeSelectProps {
  onVsComputer: () => void;
  onSolo: () => void;
  onFriends: () => void;
  onCustom?: () => void;
  onDuel?: () => void;
  onTournament?: () => void;
  soloLoading?: boolean;
}

const ModeSelect = ({
  onVsComputer,
  onSolo,
  onFriends,
  onDuel,
  onTournament,
  soloLoading = false,
}: ModeSelectProps) => {
  const reducedMotion = useReducedMotion();

  const modes: {
    key: string;
    title: ReactNode;
    onClick?: () => void;
    face: ReactNode;
    loading?: boolean;
    bare?: boolean;
  }[] = [
    {
      key: 'vs-computer',
      title: null,
      onClick: onVsComputer,
      face: <VsComputerFace />,
      bare: true,
    },
    {
      key: 'solo',
      title: null,
      onClick: onSolo,
      loading: soloLoading,
      face: <SoloFace />,
      bare: true,
    },
    {
      key: 'friends',
      title: null,
      onClick: onFriends,
      face: <FriendsFace />,
      bare: true,
    },
    {
      key: '1v1',
      title: null,
      onClick: onDuel,
      face: <DuelFace />,
      bare: true,
    },
    {
      key: 'tournament',
      title: 'Tournament',
      onClick: onTournament,
      face: <TournamentFace />,
      bare: true,
    },
  ];

  return (
    <div className="flex flex-1 flex-wrap items-center justify-center gap-2 px-4 pb-8">
      {modes.map((mode, i) => (
        <motion.div
          key={mode.key}
          custom={i}
          variants={cardVariants}
          initial={reducedMotion ? 'show' : 'hidden'}
          animate="show"
        >
          <ModeCard
            label={mode.title}
            onClick={mode.onClick}
            loading={mode.loading}
            bare={mode.bare}
          >
            {mode.face}
          </ModeCard>
        </motion.div>
      ))}
    </div>
  );
};

export default ModeSelect;
