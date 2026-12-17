import styles from './christmas.module.css';

export function Snowfall() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {Array.from({ length: 54 }, (_, i) => {
        const depth = i % 3;
        const size = 2 + depth * 2;
        return (
          <i
            key={i}
            className={styles.flake}
            style={{
              left: `${(i * 61.8) % 100}%`,
              width: size,
              height: size,
              opacity: 0.45 + depth * 0.17,
              animationDuration: `${14 - depth * 3 + (i % 4)}s`,
              animationDelay: `-${(i * 7.23) % 17}s`,
            }}
          />
        );
      })}
    </div>
  );
}

const faces = [
  'rotateY(0deg)',
  'rotateY(90deg)',
  'rotateY(180deg)',
  'rotateY(-90deg)',
  'rotateX(90deg)',
  'rotateX(-90deg)',
];

export function ChristmasGifts({ burst = false }: { burst?: boolean }) {
  return (
    <div aria-hidden="true" className={burst ? styles.burst : styles.lobby}>
      {[-1, 1].map((side) => (
        <div key={side} className={styles.flight}>
          <div className={styles.gift}>
            {faces.map((turn, i) => (
              <span
                key={turn}
                style={{
                  transform: `${turn} translateZ(.5em)`,
                  filter: `brightness(${[1, 0.78, 0.92, 0.82, 1.16, 0.65][i]})`,
                }}
              />
            ))}
            <i className={styles.bow} />
          </div>
        </div>
      ))}
    </div>
  );
}
