export type Studio = 'papel-picado' | 'stencil-forge';

function progressKey(studio: Studio): string {
  return `kiro-craft-pattern-kit.course.${studio}.v1`;
}

export function loadProgress(studio: Studio): number {
  try {
    const value = Number(localStorage.getItem(progressKey(studio)));
    return Number.isInteger(value) && value >= 0 && value <= 3 ? value : 0;
  } catch {
    return 0;
  }
}

export function markComplete(studio: Studio, lesson: number): void {
  try {
    if (lesson === loadProgress(studio) + 1) localStorage.setItem(progressKey(studio), String(lesson));
  } catch {
    // The next lesson link remains usable when storage is unavailable.
  }
}
