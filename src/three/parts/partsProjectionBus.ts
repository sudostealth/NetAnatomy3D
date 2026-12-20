export interface ProjectedPartPoint {
  id: string;
  order: number;
  x: number; // px from viewport left
  y: number; // px from viewport top
  visible: boolean;
}

type Listener = (points: ProjectedPartPoint[]) => void;

const listeners = new Set<Listener>();
let latestPoints: ProjectedPartPoint[] = [];

export function publishProjectedParts(points: ProjectedPartPoint[]) {
  latestPoints = points;
  for (const fn of listeners) {
    fn(points);
  }
}

export function subscribeProjectedParts(fn: Listener): () => void {
  listeners.add(fn);
  fn(latestPoints);
  return () => {
    listeners.delete(fn);
  };
}
