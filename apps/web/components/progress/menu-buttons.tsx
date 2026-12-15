import ButtonBase, { type ButtonBaseProps } from '@repo/ui/button-base';

/** Menu icon buttons — same yellow square as the settings button. */
export const LeaderboardButton = ({
  label = 'Leaderboard',
  ...props
}: Partial<ButtonBaseProps>) => (
  <ButtonBase
    label={label}
    {...props}
    icon={
      <g transform="translate(-24 -24) scale(2)" strokeWidth={2.5}>
        <path d="M7 4h10v4a5 5 0 0 1-10 0z" />
        <path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3" fill="none" />
        <path d="M10 13h4v3h-4z" />
        <path d="M7 19h10v2H7z" />
      </g>
    }
  />
);

export const MissionsButton = ({
  label = 'Daily missions',
  ...props
}: Partial<ButtonBaseProps>) => (
  <ButtonBase
    label={label}
    {...props}
    icon={
      <g transform="translate(-24 -24) scale(2)" strokeWidth={2.5}>
        <path d="M5 3h11l3 3v15H5z" />
        <path d="M8 10l2 2 4-4M8 16h8" fill="none" />
      </g>
    }
  />
);
