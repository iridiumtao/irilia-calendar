import { Role } from '../model/mealPlan';

// What each role may do, from the permission table in ADR-0004. The UI uses this to show or hide
// controls, so a viewer is never offered a change that Security Rules would reject (and that would
// then disappear from their screen). firestore.rules enforces the same table; test/roles.test.ts
// checks editPlans against it. editLook has no rule yet (settings/look comes with the appearance
// settings item), and manageSharing and leave are checked by test/sharing.test.ts.
export type Action =
  | 'view' // meals and shopping trips
  | 'editPlans' // create, edit and delete anyone's meals and trips, tick items
  | 'editLook' // the shared look: meal-type icons and colours, list colours
  | 'manageSharing' // invite, change roles, stop sharing
  | 'leave'; // leave the calendar

const allowed: Record<Action, Role[]> = {
  view: [Role.Owner, Role.Editor, Role.Viewer],
  editPlans: [Role.Owner, Role.Editor],
  editLook: [Role.Owner, Role.Editor],
  manageSharing: [Role.Owner],
  leave: [Role.Editor, Role.Viewer], // the owner cannot leave or hand over the calendar
};

// role is null when the user is not a member, e.g. after being removed.
export const can = (role: Role | null, action: Action): boolean =>
  role !== null && allowed[action].includes(role);
