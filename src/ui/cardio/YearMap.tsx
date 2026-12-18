/**
 * Year map of "Meine Reise": the road travelled this year as one thin line with the stops reached.
 * Owner: the endurance helper (H6) fills this in. The recap (H8) only imports it and renders
 * `<YearMap year={2026} />`. The component reads its own data and draws nothing when the year has no journey progress.
 */
export interface YearMapProps {
  year: number;
  /** Smaller drawing for a recap slide or a card. */
  compact?: boolean;
}

export function YearMap(props: YearMapProps) {
  void props;
  return null;
}
