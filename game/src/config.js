// Geargarden Escape — every balance and feel constant lives in this one block.
export const CONFIG = {
  cols: 19,
  rows: 13,
  gateBeatSteps: 4, // all gear-gates rotate every this many steps
  gearsNeeded: 3,
  gardens: [
    { name: 'Garden 1 · Sprocket Rows', seconds: 150, shortcutGates: 7, doorGates: 4 },
    { name: 'Garden 2 · Pendulum Beds', seconds: 140, shortcutGates: 9, doorGates: 6 },
    { name: 'Garden 3 · The Grand Arbor', seconds: 130, shortcutGates: 11, doorGates: 8 },
  ],
  score: { perGear: 300, perExploredCell: 2, perStep: -1, perSecondLeft: 5 },
  moveAnimMs: 130,
  gateAnimMs: 260,
};
