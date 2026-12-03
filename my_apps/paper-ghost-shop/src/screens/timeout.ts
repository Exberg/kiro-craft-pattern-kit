/** Screen 8, after the jumpscare: the "THE CANDLES DIED" banner and RETRY on a dark background. */
import { makeButton, type ScreenContext, type ScreenInstance } from './context';
import type { OrderId } from '../stages';

export const TIMEOUT_TEXT = 'THE CANDLES DIED';

export function createTimeoutScreen(ctx: ScreenContext, _orderId: OrderId): ScreenInstance {
  const el = document.createElement('div');
  el.className = 'screen timeout-screen';
  const stage = document.createElement('div');
  stage.className = 'stage timeout-stage';
  const ribbon = document.createElement('div');
  ribbon.className = 'ribbon timeout-ribbon';
  ribbon.textContent = TIMEOUT_TEXT;
  const button = makeButton('RETRY', 'timeout-button');
  button.addEventListener('click', () => {
    ctx.audio.play('sfx-click');
    ctx.send({ type: 'retry' });
  });
  stage.append(ribbon, button);
  el.appendChild(stage);
  return { el, dispose: () => {} };
}
