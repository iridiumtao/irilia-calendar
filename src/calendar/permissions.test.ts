import { Role } from '../model/mealPlan';
import { can, type Action } from './permissions';

// The permission table in ADR-0004, one row per action.
const table: Record<Action, Record<Role, boolean>> = {
  view: { [Role.Owner]: true, [Role.Editor]: true, [Role.Viewer]: true },
  editPlans: { [Role.Owner]: true, [Role.Editor]: true, [Role.Viewer]: false },
  editLook: { [Role.Owner]: true, [Role.Editor]: true, [Role.Viewer]: false },
  manageSharing: { [Role.Owner]: true, [Role.Editor]: false, [Role.Viewer]: false },
  leave: { [Role.Owner]: false, [Role.Editor]: true, [Role.Viewer]: true },
};

describe('can', () => {
  test.each(Object.entries(table).flatMap(([action, row]) => Object.entries(row).map(([role, ok]) => [action, role, ok])))(
    '%s as %s: %s',
    (action, role, ok) => {
      expect(can(role as Role, action as Action)).toBe(ok);
    },
  );

  test('someone who is not a member can do nothing', () => {
    for (const action of Object.keys(table) as Action[]) expect(can(null, action)).toBe(false);
  });
});
