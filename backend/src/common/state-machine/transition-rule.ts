export interface TransitionRule<Status, Role> {
  id: string;
  from: readonly Status[];
  to: Status;
  roles: readonly (Role | 'SYSTEM')[];
  requires?: readonly ('reason' | 'resolutionNote')[];
}

export function findTransition<Status, Role>(
  rules: readonly TransitionRule<Status, Role>[],
  from: Status,
  to: Status,
): TransitionRule<Status, Role> | undefined {
  return rules.find((rule) => rule.from.includes(from) && rule.to === to);
}
