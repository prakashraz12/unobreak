'use client';

import { useEffect, useRef, useState } from 'react';
import type { DayCount } from '../lib/api';
import { fmt } from '../lib/format';

const H = 220;
const PAD = { top: 12, right: 8, bottom: 26, left: 36 };

const dayLabel = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

/** "Nice" axis maximum and 4 gridline ticks. */
function ticks(max: number) {
  const raw = Math.max(max, 4) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const top = Math.ceil(raw) <= 1 ? 4 : step * 4;
  return [0, 1, 2, 3, 4].map((i) => (top / 4) * i);
}

/** Single-series daily chart: area (with crosshair) or bars. */
export default function TrendChart({
  data,
  variant,
  unit,
}: {
  data: DayCount[];
  variant: 'area' | 'bar';
  unit: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e!.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const grid = ticks(Math.max(0, ...data.map((d) => d.count)));
  const top = grid[grid.length - 1]!;
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const n = data.length;
  const band = n > 0 ? plotW / n : 0;
  const x = (i: number) =>
    PAD.left +
    (variant === 'bar'
      ? band * i + band / 2
      : n > 1
        ? (plotW * i) / (n - 1)
        : plotW / 2);
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;

  const line = data
    .map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d.count)}`)
    .join('');
  const area = n ? `${line}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z` : '';
  const labelEvery = Math.ceil(n / 6);

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const i =
      variant === 'bar'
        ? Math.floor(px / band)
        : Math.round((px / plotW) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, i)));
  }

  const hv = hover !== null ? data[hover] : null;

  return (
    <div ref={ref} className="relative w-full" style={{ height: H }}>
      {width > 0 && (
        <svg
          width={width}
          height={H}
          role="img"
          aria-label={`${unit} per day, last ${n} days`}
        >
          <defs>
            <linearGradient id={`fill-${unit}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#0a0a0a" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#0a0a0a" stopOpacity="0" />
            </linearGradient>
          </defs>

          {grid.map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y(t)}
                y2={y(t)}
                stroke="#ececec"
                strokeDasharray={t === 0 ? undefined : '3 4'}
              />
              <text
                x={PAD.left - 10}
                y={y(t)}
                dy="0.32em"
                textAnchor="end"
                className="fill-ink-3 text-[11px] tabular-nums"
              >
                {fmt(t)}
              </text>
            </g>
          ))}

          {data.map((d, i) =>
            i === n - 1 || (i % labelEvery === 0 && n - 1 - i >= labelEvery) ? (
              <text
                key={d.day}
                x={x(i)}
                y={H - 6}
                textAnchor={
                  i === n - 1
                    ? 'end'
                    : i === 0 && variant === 'area'
                      ? 'start'
                      : 'middle'
                }
                className="fill-ink-3 text-[11px]"
              >
                {dayLabel(d.day)}
              </text>
            ) : null,
          )}

          {variant === 'area' ? (
            <>
              <path d={area} fill={`url(#fill-${unit})`} />
              <path
                d={line}
                fill="none"
                stroke="#0a0a0a"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {hover !== null && hv && (
                <>
                  <line
                    x1={x(hover)}
                    x2={x(hover)}
                    y1={PAD.top}
                    y2={y(0)}
                    stroke="#0a0a0a"
                    strokeOpacity={0.15}
                  />
                  <circle
                    cx={x(hover)}
                    cy={y(hv.count)}
                    r={4.5}
                    fill="#0a0a0a"
                    stroke="#fff"
                    strokeWidth={2}
                  />
                </>
              )}
            </>
          ) : (
            data.map((d, i) => {
              const bw = Math.max(2, band - 2);
              const h = y(0) - y(d.count);
              const r = Math.min(4, bw / 2, h);
              const x0 = x(i) - bw / 2;
              const y0 = y(d.count);
              // Rounded top only; flat on the baseline.
              const path = `M${x0},${y(0)}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + bw - r}Q${x0 + bw},${y0} ${x0 + bw},${y0 + r}V${y(0)}Z`;
              return (
                <path
                  key={d.day}
                  d={h > 0 ? path : ''}
                  fill="#0a0a0a"
                  fillOpacity={hover === null || hover === i ? 0.9 : 0.25}
                />
              );
            })
          )}

          <rect
            x={PAD.left}
            y={PAD.top}
            width={plotW}
            height={plotH}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
      )}

      {hover !== null && hv && (
        <div
          className="pointer-events-none absolute z-10 rounded-lg border border-line bg-canvas px-3 py-2 shadow-[0_4px_16px_rgba(0,0,0,0.08)]"
          style={{
            left: Math.min(Math.max(x(hover), 70), width - 70),
            top: Math.max(0, y(hv.count) - 64),
            transform: 'translateX(-50%)',
          }}
        >
          <div className="text-[11px] text-ink-3">{dayLabel(hv.day)}</div>
          <div className="text-[13px] font-semibold tabular-nums">
            {fmt(hv.count)} {unit}
          </div>
        </div>
      )}
    </div>
  );
}
