import { targetFilename, type OrderId } from '../stages';

const assets = import.meta.glob<string>('../targets/*.svg', { eager: true, query: '?raw', import: 'default' });

export function targetSvg(id: OrderId): string {
  const svg = assets[`../targets/${targetFilename(id)}`];
  if (svg === undefined) throw new Error(`Missing target ${id}`);
  return svg;
}
