export interface UnoRules {
  startingHandSize: number;
  allowStacking: boolean;
  allowJumpIn: boolean;
  allowDrawUntilPlayable: boolean;
  drawAfterPlayableCard: boolean;
  unoPenaltyCards: number;
  wildDrawFourChallenge: boolean;
  /** Playing a 7 swaps hands with a chosen player; a 0 passes every hand on. */
  sevenZero?: boolean;
  /** Forgetting UNO isn't auto-punished: other players have to catch it. */
  unoCatch?: boolean;
  /** Adds Skip-All and Shuffle-Hands cards to the deck. */
  specialCards?: boolean;
  turnTimeLimit: number | null;
  totalGameTime: number | null;
  minPlayers: number;
  maxPlayers: number;
}

export const classicRules: UnoRules = {
  startingHandSize: 7,
  allowStacking: false,
  allowJumpIn: false,
  allowDrawUntilPlayable: false,
  drawAfterPlayableCard: false,
  unoPenaltyCards: 2,
  minPlayers: 2,
  maxPlayers: 4,
  wildDrawFourChallenge: true,
  turnTimeLimit: 15,
  totalGameTime: 300,
};

/** The house rules a lobby host may toggle (all off = classic). */
export type HouseRuleKey =
  | 'allowStacking'
  | 'allowJumpIn'
  | 'allowDrawUntilPlayable'
  | 'drawAfterPlayableCard'
  | 'sevenZero'
  | 'unoCatch'
  | 'specialCards';

export const HOUSE_RULE_KEYS: readonly HouseRuleKey[] = [
  'allowStacking',
  'allowJumpIn',
  'allowDrawUntilPlayable',
  'drawAfterPlayableCard',
  'sevenZero',
  'unoCatch',
  'specialCards',
];

/** Allowed game lengths (seconds) and turn limits a host may choose. */
export const GAME_TIME_OPTIONS = [180, 300, 600] as const;
export const TURN_TIME_OPTIONS = [10, 15, 20] as const;

export interface HouseRules {
  toggles: Partial<Record<HouseRuleKey, boolean>>;
  totalGameTime?: number;
  turnTimeLimit?: number;
}

/**
 * Build engine rules from a host's (untrusted) house-rule choices: unknown
 * keys are ignored and times must be one of the allowed options.
 */
export function rulesFrom(house: HouseRules | null | undefined): UnoRules {
  const rules: UnoRules = { ...classicRules };
  if (!house) return rules;
  for (const key of HOUSE_RULE_KEYS) {
    if (house.toggles?.[key] === true) rules[key] = true;
  }
  if (
    (GAME_TIME_OPTIONS as readonly number[]).includes(house.totalGameTime ?? -1)
  ) {
    rules.totalGameTime = house.totalGameTime!;
  }
  if (
    (TURN_TIME_OPTIONS as readonly number[]).includes(house.turnTimeLimit ?? -1)
  ) {
    rules.turnTimeLimit = house.turnTimeLimit!;
  }
  return rules;
}
