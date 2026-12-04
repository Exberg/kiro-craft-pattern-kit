import type { Progress } from '../game/progress';
import { loadGuest } from './guest';
import { updateGhostCompletion } from './client';

export async function syncGhostCompletion(progress: Progress): Promise<void> {
  const guest = loadGuest();
  if (guest?.wallShared) await updateGhostCompletion(guest.token, progress.served.length);
}
