import type { Shape } from './fingering';

/** The shapes a player added to one song, by the chord name they are played for. The name is the one on screen. */
export type OwnShapes = Record<string, Shape[]>;

export const MAX_FRET = 24;

const isShape = (v: unknown): v is Shape =>
  Array.isArray(v) && v.length === 6 && v.every((f) => Number.isInteger(f) && f >= -1 && f <= MAX_FRET) && v.some((f) => f >= 0);

/** Shapes from a file, the database or another device, without anything that cannot be drawn. */
export function readOwnShapes(value: unknown): OwnShapes | undefined {
  let data = value;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      return undefined;
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return undefined;
  return Object.fromEntries(
    Object.entries(data)
      .map(([name, shapes]) => [name, Array.isArray(shapes) ? shapes.filter(isShape) : []] as const)
      .filter(([, shapes]) => shapes.length > 0)
  );
}

/** Puts `next` in the place of `old`: old null adds a shape, next null removes one. The same shape is kept once. */
export function changeShape(own: OwnShapes, name: string, old: Shape | null, next: Shape | null): OwnShapes {
  const same = (a: Shape | null, b: Shape | null) => !!a && !!b && a.join() === b.join();
  const have = Object.prototype.hasOwnProperty.call(own, name) ? own[name] : [];
  const rest = have.filter((s) => same(s, old) || !same(s, next));
  const shapes = old ? rest.flatMap((s) => (same(s, old) ? (next ? [next] : []) : [s])) : next ? [...rest, next] : rest;
  const { [name]: _gone, ...others } = own;
  return shapes.length ? { ...others, [name]: shapes } : others;
}
