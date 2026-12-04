import { orderDifficulty } from '../stages';
/** The tutorial runs on Order 1-1, so it quotes that Order's pass mark. */
const TUTORIAL_PASS_PERCENT = Math.round(orderDifficulty('1-1').passScore * 100);
export type ElementKey =
  | 'orderCard'
  | 'foldedSheet'
  | 'blade'
  | 'gouge'
  | 'peek'
  | 'candles'
  | 'serve';

export interface TutorialStep {
  target: ElementKey;
  text: string;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  { target: 'orderCard', text: 'This ghost wants that. Unfolded. No pressure.' },
  { target: 'foldedSheet', text: 'I folded the paper for you. The left edge is the fold.' },
  // Step 3 is the false hint; step 4 corrects it.
  { target: 'blade', text: 'Cut along the open edge, never the fold. Hehe.' },
  { target: 'blade', text: 'Kidding! Cut against the fold and the shape doubles.' },
  { target: 'gouge', text: 'Draw a loop to punch a hole. The middle falls out.' },
  { target: 'peek', text: 'Hold this to peek at the unfolded paper.' },
  { target: 'candles', text: 'When the last candle dies, so do your chances.' },
  { target: 'serve', text: `Hand it over when it looks right. ${TUTORIAL_PASS_PERCENT}% will do.` },
];
