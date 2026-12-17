'use client';

import { useEffect, useState } from 'react';
import { useSocket, useSocketEvent } from '@repo/socket';

/** Live "N global online" text for the menu bottom bar. */
const OnlineCount = () => {
  const { socket, isConnected } = useSocket();
  const [count, setCount] = useState<number | null>(null);

  // Initial value on (re)connect; live updates arrive via `presence:count`.
  useEffect(() => {
    if (!socket || !isConnected) return;
    let cancelled = false;
    socket
      .timeout(10_000)
      .emitWithAck('presence:count')
      .then((res: { count: number }) => {
        if (!cancelled) setCount(res.count);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [socket, isConnected]);

  useSocketEvent<[{ count: number }]>('presence:count', ({ count }) =>
    setCount(count),
  );

  return (
    <div
      className="font-display text-xs font-black uppercase italic tracking-wide text-white [-webkit-text-stroke:2px_#6b2f00] [paint-order:stroke_fill] [text-shadow:0_2px_0_rgba(0,0,0,0.4)]"
      title="Players online now"
    >
      {count === null ? '–' : count.toLocaleString()} global online
    </div>
  );
};

export default OnlineCount;
