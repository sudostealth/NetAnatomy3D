import { getPartById, getParts } from '../../../data/loader';
import type { LabBuilderProps, LabPartDefinition, LabPartId } from './types';

function toLabPartDefinition(raw: ReturnType<typeof getParts>[number]): LabPartDefinition {
  return {
    ...raw,
    defaultProps: raw.defaultProps as unknown as LabBuilderProps,
    hotspots: raw.hotspots.map((h) => ({
      ...h,
      unverified: h.unverified ?? raw.unverified,
    })),
  };
}

export const LAB_PARTS: LabPartDefinition[] = getParts().map(toLabPartDefinition);

export function getLabPartById(id: LabPartId | string): LabPartDefinition {
  const found = getPartById(id);
  if (found) return toLabPartDefinition(found);
  return LAB_PARTS[0];
}
