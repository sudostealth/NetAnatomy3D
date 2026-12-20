import { z } from 'zod';

export const LocalizedTextSchema = z.object({
  en: z.string().min(1),
  bn: z.string().min(1),
});

export type LocalizedText = z.infer<typeof LocalizedTextSchema>;

export const PartKindSchema = z.enum([
  'top-cover',
  'screws',
  'faceplate',
  'rack-ears',
  'pcb',
  'soc-heatsink',
  'memory-ic',
  'sfp-cages',
  'magnetics',
  'psu',
  'fan',
  'ribbon-cable',
  'power-cable',
  'optical-bosa',
  'antenna',
  'rubber-feet',
  'bottom-plate',
  'chassis-frame',
]);

export type PartKind = z.infer<typeof PartKindSchema>;

export const PartNodeSchema = z.object({
  id: z.string().min(1),
  order: z.number().int().min(1),
  name: LocalizedTextSchema,
  function: LocalizedTextSchema,
  keySpec: z.string().min(1),
  material: z.string().min(1),
  fasteners: z.string().default('—'),
  tool: z.string().default('None'),
  connections: z.array(z.string()).default([]),
  kind: PartKindSchema,
  /** Approximate part box dimensions [W, H, D] in mm */
  sizeMm: z.tuple([z.number().positive(), z.number().positive(), z.number().positive()]),
  /** Resting position offset from chassis center [X, Y, Z] in mm */
  offsetMm: z.tuple([z.number(), z.number(), z.number()]),
  /** Full explode translation vector [X, Y, Z] in mm at explode = 1.0 */
  explodeVectorMm: z.tuple([z.number(), z.number(), z.number()]),
  /** Order in which parts assemble (1 = first placed inside chassis, N = last fastened on) */
  assemblyOrder: z.number().int().min(1),
  /** Optional EN/BN instruction shown during assembly stepper */
  instruction: LocalizedTextSchema.optional(),
  documented: z.boolean(),
  source: z.string().optional(),
  qty: z.number().int().min(1).default(1),
});

export type PartNode = z.infer<typeof PartNodeSchema>;

export const DevicePartsTreeSchema = z.object({
  deviceId: z.string().min(1),
  documentedLayout: z.boolean(),
  disclaimer: LocalizedTextSchema.optional(),
  sourceSummary: z.string().optional(),
  parts: z.array(PartNodeSchema).min(3),
});

export type DevicePartsTree = z.infer<typeof DevicePartsTreeSchema>;
