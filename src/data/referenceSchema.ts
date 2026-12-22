import { z } from 'zod';

export const ReferenceElementKindSchema = z.enum([
  'port',
  'sfp-cage',
  'led',
  'button',
  'switch',
  'vent',
  'fan',
  'psu',
  'label',
  'screw',
  'rack-ear',
  'mounting-hole',
  'antenna',
  'ground-lug',
  'dc-jack',
  'console',
  'usb',
  'reset',
  'sticker',
  'logo-area',
  'lcd',
  'blank-panel',
]);
export type ReferenceElementKind = z.infer<typeof ReferenceElementKindSchema>;

export const ReferenceElementShapeSchema = z.enum(['rect', 'round', 'slot']);
export type ReferenceElementShape = z.infer<typeof ReferenceElementShapeSchema>;

export const ReferenceConfidenceSchema = z.enum(['high', 'medium', 'low']);
export type ReferenceConfidence = z.infer<typeof ReferenceConfidenceSchema>;

export const ReferenceCoverageStatusSchema = z.enum(['verified', 'partial', 'missing']);
export type ReferenceCoverageStatus = z.infer<typeof ReferenceCoverageStatusSchema>;

export const ReferenceSourceSchema = z.object({
  title: z.string().min(1),
  url: z.string().url(),
  retrievedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sourceType: z.enum([
    'product-page',
    'datasheet-pdf',
    'quick-guide',
    'installation-manual',
    'block-diagram',
    'port-table',
    'catalog-spec',
  ]),
  notes: z.string().optional(),
});
export type ReferenceSource = z.infer<typeof ReferenceSourceSchema>;

export const ReferenceElementPositionSchema = z.object({
  /** Horizontal center X in mm from the face's bottom-left corner (rightward +X) */
  x: z.number(),
  /** Vertical center Y in mm from the face's bottom-left corner (upward +Y) */
  y: z.number(),
  origin: z.literal('face-bottom-left'),
  anchor: z.literal('element-center'),
});

export const ReferenceElementSizeSchema = z.object({
  widthMM: z.number().positive(),
  heightMM: z.number().positive(),
  depthMM: z.number().nonnegative().optional(),
});

export const ReferenceElementSchema = z.object({
  id: z.string().min(1),
  kind: ReferenceElementKindSchema,
  /** Exact silkscreen/printed label text; empty string if unmarked */
  label: z.string(),
  position: ReferenceElementPositionSchema,
  size: ReferenceElementSizeSchema,
  shape: ReferenceElementShapeSchema,
  color: z.string().min(1),
  material: z.string().min(1),
  verified: z.boolean(),
  confidence: ReferenceConfidenceSchema,
  notes: z.string(),
});
export type ReferenceElement = z.infer<typeof ReferenceElementSchema>;

export const ReferenceFaceSchema = z.object({
  widthMM: z.number().positive(),
  heightMM: z.number().positive(),
  coverageStatus: ReferenceCoverageStatusSchema,
  verified: z.boolean(),
  confidence: ReferenceConfidenceSchema,
  intentionallyEmpty: z.boolean().optional(),
  notes: z.string(),
  elements: z.array(ReferenceElementSchema),
});
export type ReferenceFace = z.infer<typeof ReferenceFaceSchema>;

export const ReferenceDeviceSchema = z.object({
  deviceId: z.string().min(1),
  brand: z.string().min(1),
  model: z.string().min(1),
  name: z.string().min(1),
  priorityGroup: z.enum(['top-15', 'standard']),
  units: z.literal('mm'),
  coordinateSystem: z.literal('mm-bottom-left-front-y-up'),
  mediaUsagePolicy: z.literal('diagrams-data-only-no-photo-textures'),
  dimensionsMM: z.object({
    width: z.number().positive(),
    height: z.number().positive(),
    depth: z.number().positive(),
    rackUnits: z.number().nonnegative().optional(),
  }),
  verified: z.boolean(),
  confidence: ReferenceConfidenceSchema,
  sources: z.array(ReferenceSourceSchema).min(1),
  notes: z.string(),
  faces: z.object({
    front: ReferenceFaceSchema,
    rear: ReferenceFaceSchema,
    left: ReferenceFaceSchema,
    right: ReferenceFaceSchema,
    top: ReferenceFaceSchema,
    bottom: ReferenceFaceSchema,
  }),
});
export type ReferenceDevice = z.infer<typeof ReferenceDeviceSchema>;
