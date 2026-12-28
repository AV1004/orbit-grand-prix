/**
 * The one-minute tour: the stops someone in a hurry should see. Who he is,
 * the work, two projects, the skills, and how to reach him. It plays by itself; a tap skips
 * ahead, the left side goes back, and it ends at the contact wall.
 */
export type Stop =
  /** a shot of the star */
  | { star: number; hold: number }
  | {
    world: string;
    phase: number;
    /** seconds of his walk that have already happened when the picture opens */
    skip: number;
    /** which of the stop's boards to read */
    board?: number;
    /** seconds on screen */
    hold: number;
  };

export const TOUR: Stop[] = [
  { star: 1, hold: 2.5 },
  { world: 'origin', phase: 1, skip: 1, hold: 3 },
  { world: 'origin', phase: 2, skip: 2.5, hold: 3.5 },
  { world: 'career', phase: 5, skip: 3, board: 0, hold: 6 },
  { world: 'career', phase: 5, skip: 3, board: 1, hold: 5.5 },
  { world: 'career', phase: 3, skip: 3, board: 0, hold: 5.5 },
  { world: 'workshop', phase: 1, skip: 6, hold: 4 },
  { world: 'workshop', phase: 4, skip: 8, hold: 4 },
  { world: 'tech', phase: 1, skip: 1, hold: 4 },
  { world: 'signal', phase: 2, skip: 4, hold: 4 },
];
