'use client';

import { useEffect } from 'react';
import {
  motion,
  useAnimationFrame,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'framer-motion';

interface TurnRingProps {
  direction: 1 | -1;
  color: string;
}

export default function TurnRing({ direction, color }: TurnRingProps) {
  const reducedMotion = useReducedMotion();
  const angle = useMotionValue(0);
  const speed = useSpring(direction, { stiffness: 110, damping: 21 });
  const clockwise = useTransform(speed, [-1, 1], [0, 1]);
  const counterclockwise = useTransform(speed, [-1, 1], [1, 0]);

  useEffect(() => {
    if (reducedMotion) speed.jump(direction);
    else speed.set(direction);
  }, [direction, reducedMotion, speed]);

  // Ease through zero on Reverse without resetting the ring's position.
  useAnimationFrame((_, delta) => {
    if (!reducedMotion) angle.set(angle.get() + speed.get() * delta * 0.06);
  });

  return (
    <div
      aria-hidden="true"
      data-turn-ring={direction}
      className="pointer-events-none absolute left-1/2 top-1/2 motion-safe:transition-colors motion-safe:duration-300"
      style={{
        color,
        width: 'calc(var(--cw, 80px) * 3.6)',
        aspectRatio: '1',
        transform: 'translate(-50%, -50%) scaleY(0.76)',
        opacity: 0.65,
        filter: 'drop-shadow(0 2px 3px #0003)',
      }}
    >
      <motion.div className="size-full" style={{ rotate: angle }}>
        <svg viewBox="-110 -110 220 220" width="100%" height="100%">
          {[clockwise, counterclockwise].map((opacity, i) => (
            <motion.g key={i} style={{ opacity }}>
              <g transform={i === 1 ? 'scale(1 -1)' : undefined}>
                {[0, 180].map((rotation) => (
                  <g key={rotation} transform={`rotate(${rotation})`}>
                    <path
                      d="M35 -90 A97 97 0 0 1 59 77 L67 88 L28 93 L40 56 L49 66 C104 26 105 -50 35 -90Z"
                      fill="currentColor"
                      stroke="white"
                      strokeOpacity=".35"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M92 -10 Q98 38 54 74 L61 83 L35 88"
                      fill="none"
                      stroke="white"
                      strokeOpacity=".22"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                    <path
                      d="M99 23l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"
                      fill="white"
                      fillOpacity=".6"
                    />
                  </g>
                ))}
              </g>
            </motion.g>
          ))}
        </svg>
      </motion.div>
    </div>
  );
}
