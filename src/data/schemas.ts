import { z } from 'zod';

export const DeviceCategorySchema = z.enum([
  'router',
  'switch',
  'olt',
  'onu',
  'media-converter',
  'access-point',
  'splitter',
  'calibration',
  // ADD-0 extended hardware taxonomy
  'firewall',
  'bras',
  'wlc',
  'load-balancer',
  'modem',
  'hub-repeater-bridge',
  'sdn-controller',
  'odf',
  'patch-panel',
  'attenuator',
  'wdm',
  'splice-closure',
  'fdb-box',
  'coax-splitter',
  'test-instrument',
  'rack',
  'pdu',
  'ups',
  'fan-tray',
  'cable-management',
  'iot-gateway',
  'server-appliance',
]);
export type DeviceCategory = z.infer<typeof DeviceCategorySchema>;

export const RuSizeSchema = z.union([
  z.enum(['0U', '1U', '2U', '3U', '4U', '6U', '9U', '12U', '24U', '42U']),
  z.string().regex(/^\d+U$/),
]);
export type RuSize = z.infer<typeof RuSizeSchema>;

export const RailTypeSchema = z.enum(['rack', 'wall', 'pole', 'desktop', 'handheld']);
export type RailType = z.infer<typeof RailTypeSchema>;

export const PowerSourceSchema = z.enum(['AC', 'DC -48V', 'PoE', 'battery', 'none']);
export type PowerSource = z.infer<typeof PowerSourceSchema>;

export const PortRoleSchema = z.enum([
  'uplink',
  'access',
  'mgmt',
  'test',
  'monitor',
  'PON',
  'console',
  'power',
  'usb',
]);
export type PortRole = z.infer<typeof PortRoleSchema>;

export const FormFactorSchema = z.enum([
  '0U',
  '1U',
  '2U',
  '3U',
  '4U',
  'desktop',
  'wall',
  'pole',
  'handheld',
  'outdoor',
  'compact',
  'rack',
]);
export type FormFactor = z.infer<typeof FormFactorSchema>;

export const Vector3TupleSchema = z.tuple([z.number(), z.number(), z.number()]);

export const PortTypeSchema = z.enum([
  'RJ45',
  'SFP',
  'SFP+',
  'SFP28',
  'QSFP+',
  'SC/APC',
  'SC/UPC',
  'LC/UPC',
  'LC/APC',
  'FC',
  'ST',
  'MPO',
  'console',
  'mgmt',
  'USB',
  'DC',
  'PON',
  'RJ11',
  'coax',
]);
export type PortType = z.infer<typeof PortTypeSchema>;

export const MediumSchema = z.enum([
  'copper',
  'smf',
  'mmf',
  'passive',
  'dac',
  'power',
  'serial',
  'usb',
]);
export type MediumType = z.infer<typeof MediumSchema>;

export const PolishSchema = z.enum(['UPC', 'APC', 'PC', 'N/A']);
export type PolishType = z.infer<typeof PolishSchema>;

export const PonTypeSchema = z.enum(['GPON', 'EPON', 'XGS-PON', 'XPON', 'N/A']);
export type PonType = z.infer<typeof PonTypeSchema>;

export const PoeTypeSchema = z.enum(['none', 'af', 'at', 'bt', 'passive-24v']);
export type PoeType = z.infer<typeof PoeTypeSchema>;

export const PortSchema = z.object({
  id: z.string(),
  label: z.string(),
  type: PortTypeSchema,
  /** Local position in mm relative to device center */
  position: Vector3TupleSchema,
  /** Outward surface normal */
  normal: Vector3TupleSchema.default([0, 0, 1]),
  speed: z.array(z.string()),
  medium: MediumSchema,
  polish: PolishSchema.default('N/A'),
  poe: PoeTypeSchema.optional(),
  poeBudgetW: z.number().nonnegative().optional(),
  ponType: PonTypeSchema.optional(),
  wavelengthNm: z.array(z.number()).optional(),
  insertionLossDb: z.number().nonnegative().optional(),
  notes: z.string(),
  whatIsIt: z.string().optional(),
  whereUsedInIsp: z.string().optional(),
  typicalUse: z.enum(['uplink', 'access', 'mgmt', 'console', 'pon', 'power', 'usb']).optional(),
  role: PortRoleSchema.optional(),
  passive: z.boolean().optional(),
  macSerialNote: z.string().optional(),
  cliCommands: z.array(z.string()).optional(),
  commonFaults: z.array(z.string()).optional(),
  unverified: z.boolean().optional(),
});
export type PortData = z.infer<typeof PortSchema>;

export const SlotSchema = z.object({
  id: z.string(),
  label: z.string(),
  acceptedModuleTypes: z.array(z.string()).min(1),
  position: Vector3TupleSchema,
  normal: Vector3TupleSchema.default([0, 0, 1]),
  defaultModuleId: z.string().optional(),
  notes: z.string().optional(),
});
export type SlotData = z.infer<typeof SlotSchema>;

export const LedSchema = z.object({
  id: z.string(),
  label: z.string(),
  color: z.enum(['green', 'amber', 'red', 'blue', 'cyan']),
  position: Vector3TupleSchema,
  normal: Vector3TupleSchema.default([0, 0, 1]),
  meaning: z.string(),
  faultMeaning: z.string().optional(),
});
export type LedData = z.infer<typeof LedSchema>;

export const QuizQuestionSchema = z.object({
  id: z.string(),
  question: z.string(),
  options: z.array(z.string()).min(2),
  correctIndex: z.number().int().nonnegative(),
  explanation: z.string(),
});
export type QuizQuestionData = z.infer<typeof QuizQuestionSchema>;

export const DimensionsMmSchema = z.object({
  width: z.number().positive(),
  height: z.number().positive(),
  depth: z.number().positive(),
  rackUnits: z.number().nonnegative().optional(),
});

export const DevicePartKindSchema = z.enum([
  'cover',
  'psu',
  'fan',
  'mainboard',
  'linecard',
  'sfp-cage',
  'bosa',
  'heatsink',
]);
export type DevicePartKind = z.infer<typeof DevicePartKindSchema>;

export const DevicePartSchema = z.object({
  id: z.string(),
  label: z.string(),
  kind: DevicePartKindSchema,
  role: z.string(),
  /** Local position in mm relative to chassis center */
  position: Vector3TupleSchema,
  /** Physical bounding size [width, height, depth] in mm */
  size: Vector3TupleSchema,
  /** Explosion vector offset [dx, dy, dz] in mm at explode=1 */
  explodeOffset: Vector3TupleSchema,
  notes: z.string().optional(),
});
export type DevicePartData = z.infer<typeof DevicePartSchema>;

export const TourStopSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  /** Camera position in mm relative to device center */
  cameraOffsetMm: Vector3TupleSchema,
  /** Orbit target in mm relative to device center */
  targetOffsetMm: Vector3TupleSchema,
  hotspotId: z.string().optional(),
});
export type TourStopData = z.infer<typeof TourStopSchema>;

export const FaceNameSchema = z.enum(['front', 'rear', 'top', 'bottom', 'left', 'right']);
export type FaceName = z.infer<typeof FaceNameSchema>;

export const DeviceShapeSchema = z.object({
  type: z.enum(['box', 'roundedBox', 'disc', 'custom']),
  cornerRadiusMM: z.number().nonnegative().optional(),
  draftAngleDeg: z.number().nonnegative().optional(),
  domeHeightMM: z.number().nonnegative().optional(),
});
export type DeviceShapeData = z.infer<typeof DeviceShapeSchema>;

export const FaceMaterialSchema = z.object({
  finish: z.enum([
    'brushedAluminium',
    'blackAnodized',
    'slatePowderCoat',
    'whiteAbsMatte',
    'darkAbsMatte',
    'whitePolycarbonate',
    'galvanizedSteel',
    'clearPolycarbonate',
    'sheetMetalBlack',
  ]),
  color: z.string().optional(),
});
export type FaceMaterialData = z.infer<typeof FaceMaterialSchema>;

export const FaceElementKindSchema = z.enum([
  'port',
  'led',
  'button',
  'vent',
  'fan',
  'psu-bay',
  'line-card-slot',
  'blank-panel',
  'lcd',
  'screw',
  'label',
  'rackEar',
  'wallBracket',
  'foot',
  'antenna',
  'groundStud',
  'stickerArea',
  'dip-switch',
]);
export type FaceElementKind = z.infer<typeof FaceElementKindSchema>;

export const FacePortSubtypeSchema = z.enum([
  'rj45',
  'sfp',
  'sfpPlus',
  'sfp28',
  'qsfpPlus',
  'scApc',
  'scUpc',
  'lc',
  'usbA',
  'usbC',
  'console-rj45',
  'dc-barrel',
  'dc-terminal',
  'iec-c14',
  'pon-sc',
  'pots-rj11',
  'coax',
]);
export type FacePortSubtype = z.infer<typeof FacePortSubtypeSchema>;

export const FaceElementPropsSchema = z
  .object({
    subtype: FacePortSubtypeSchema.optional(),
    labelText: z.string().optional(),
    subLabel: z.string().optional(),
    ledColor: z.enum(['green', 'amber', 'red', 'blue', 'cyan', 'white']).optional(),
    ledRole: z.enum(['pwr', 'pon', 'los', 'usr', 'alm', 'link', 'wlan', 'sys']).optional(),
    isRing: z.boolean().optional(),
    buttonStyle: z.enum(['push', 'recessed-pinhole', 'toggle', 'rocker']).optional(),
    ventPattern: z.enum(['slots', 'honeycomb', 'circles']).optional(),
    rows: z.number().int().positive().optional(),
    cols: z.number().int().positive().optional(),
    diameterMM: z.number().positive().optional(),
    bladeCount: z.number().int().positive().optional(),
    psuType: z.enum(['ac-iec', 'dc-48v', 'dual-ac-dc', 'blank']).optional(),
    cardCode: z.string().optional(),
    dustCap: z.boolean().optional(),
    poe: PoeTypeSchema.optional(),
    isKeyhole: z.boolean().optional(),
    isCeilingRing: z.boolean().optional(),
    hasLcd: z.boolean().optional(),
    lcdLines: z.array(z.string()).optional(),
    orientation: z.enum(['horizontal', 'vertical']).optional(),
    isBlank: z.boolean().optional(),
    antennaColor: z.enum(['white', 'dark']).optional(),
    portCount: z.number().int().positive().optional(),
    pitchMM: z.number().positive().optional(),
    angleDeg: z.number().optional(),
    fontSizeMM: z.number().positive().optional(),
    align: z.enum(['left', 'center', 'right']).optional(),
    unverified: z.boolean().optional(),
  })
  .catchall(z.unknown());
export type FaceElementProps = z.infer<typeof FaceElementPropsSchema>;

export const FaceElementSchema = z.object({
  id: z.string(),
  kind: FaceElementKindSchema,
  /** Element center X in mm measured from the face's top-left corner */
  x: z.number(),
  /** Element center Y in mm measured from the face's top-left corner */
  y: z.number(),
  w: z.number().positive().optional(),
  h: z.number().positive().optional(),
  rotation: z.number().optional(),
  /** Links to PortSchema.id or SlotSchema.id or LedSchema.id */
  portId: z.string().optional(),
  props: FaceElementPropsSchema.optional(),
  unverified: z.boolean().optional(),
});
export type FaceElementData = z.infer<typeof FaceElementSchema>;

export const DeviceFaceSchema = z.object({
  widthMM: z.number().positive(),
  heightMM: z.number().positive(),
  intentionallyEmpty: z.boolean().optional(),
  material: FaceMaterialSchema.optional(),
  elements: z.array(FaceElementSchema),
});
export type DeviceFaceData = z.infer<typeof DeviceFaceSchema>;

export const DeviceFacesSchema = z.object({
  front: DeviceFaceSchema,
  rear: DeviceFaceSchema,
  top: DeviceFaceSchema,
  bottom: DeviceFaceSchema,
  left: DeviceFaceSchema,
  right: DeviceFaceSchema,
});
export type DeviceFacesData = z.infer<typeof DeviceFacesSchema>;

export const CardSlotSchema = z.object({
  id: z.string(),
  label: z.string(),
  acceptedCardTypes: z.array(z.string()).min(1),
  position: Vector3TupleSchema.optional(),
  sizeMm: Vector3TupleSchema.optional(),
  installedCardId: z.string().optional(),
  notes: z.string().optional(),
  unverified: z.boolean().optional(),
});
export type CardSlotData = z.infer<typeof CardSlotSchema>;

export const FiberTraySchema = z.object({
  id: z.string(),
  label: z.string(),
  kind: z.enum(['splice-tray', 'cassette', 'patch-tray', 'management-tray']).default('splice-tray'),
  capacityFibers: z.number().int().positive().optional(),
  adapterType: z.string().optional(),
  portCount: z.number().int().positive().optional(),
  position: Vector3TupleSchema.optional(),
  notes: z.string().optional(),
  unverified: z.boolean().optional(),
});
export type FiberTrayData = z.infer<typeof FiberTraySchema>;

export const DeviceInteractionSchema = z.object({
  id: z.string(),
  label: z.string(),
  kind: z.enum(['door', 'tray', 'latch', 'switch', 'panel', 'handle', 'cover', 'knob', 'button']),
  axis: z.enum(['x', 'y', 'z']).optional(),
  angleDeg: z.number().optional(),
  travelMm: z.number().optional(),
  defaultOpen: z.boolean().optional(),
  notes: z.string().optional(),
});
export type DeviceInteractionData = z.infer<typeof DeviceInteractionSchema>;

export const SimulationBlockSchema = z.object({
  engine: z.string().optional(),
  mode: z.string().optional(),
  defaultScenario: z.string().optional(),
  insertionLossDb: z.number().nonnegative().optional(),
  returnLossDb: z.number().nonnegative().optional(),
  wavelengthsNm: z.array(z.number().positive()).optional(),
  parameters: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  notes: z.string().optional(),
  unverified: z.boolean().optional(),
});
export type SimulationBlockData = z.infer<typeof SimulationBlockSchema>;

export const TestInstrumentPortSchema = z.object({
  id: z.string().optional(),
  label: z.string().optional(),
  connectorType: z.string(),
  polish: PolishSchema.default('UPC'),
  role: PortRoleSchema.optional(),
  wavelengthsNm: z.array(z.number().positive()).optional(),
  notes: z.string().optional(),
  unverified: z.boolean().optional(),
});
export type TestInstrumentPortData = z.infer<typeof TestInstrumentPortSchema>;

export const TestInstrumentSpecSchema = z.object({
  measures: z.array(z.string()).optional(),
  wavelengthsNm: z.array(z.number().positive()).optional(),
  dynamicRangeDb: z.number().nonnegative().optional(),
  deadZoneM: z.number().nonnegative().optional(),
  pulseWidthsNs: z.array(z.number().positive()).optional(),
  displayModes: z.array(z.string()).optional(),
  ports: z.array(TestInstrumentPortSchema).optional(),
  battery: z.string().optional(),
  accuracy: z.string().optional(),
  unverified: z.boolean().optional(),
});
export type TestInstrumentSpecData = z.infer<typeof TestInstrumentSpecSchema>;

export const RackMountZoneSchema = z.object({
  id: z.string(),
  label: z.string(),
  side: z.enum(['left', 'right', 'rear', 'top', 'bottom', 'front']),
  ruSize: RuSizeSchema.optional(),
  notes: z.string().optional(),
});
export type RackMountZoneData = z.infer<typeof RackMountZoneSchema>;

export const RackCableEntrySchema = z.object({
  id: z.string(),
  location: z.enum(['top', 'bottom', 'rear', 'left', 'right']),
  kind: z.enum(['brush', 'grommet', 'knockout', 'tray', 'open']).optional(),
  sizeMm: z.tuple([z.number().positive(), z.number().positive()]).optional(),
  notes: z.string().optional(),
});
export type RackCableEntryData = z.infer<typeof RackCableEntrySchema>;

export const RackSpecSchema = z.object({
  heightU: z.number().int().positive(),
  widthMm: z.number().positive().default(482.6),
  usableWidthMm: z.number().positive().optional(),
  depthMm: z.number().positive(),
  railSpacingMm: z.number().positive().optional(),
  doorOptions: z.array(z.string()).optional(),
  sidePanelOptions: z.array(z.string()).optional(),
  pduMountZones: z.array(RackMountZoneSchema).optional(),
  cableEntryPoints: z.array(RackCableEntrySchema).optional(),
  unverified: z.boolean().optional(),
});
export type RackSpecData = z.infer<typeof RackSpecSchema>;

export const VirtualFunctionSchema = z.object({
  code: z.string(),
  name: z.string(),
  plane: z.enum(['control', 'user', 'management']),
  description: z.string(),
});
export type VirtualFunctionData = z.infer<typeof VirtualFunctionSchema>;

export const LogicalInterfaceSchema = z.object({
  name: z.string(),
  protocol: z.string(),
  from: z.string(),
  to: z.string(),
  plane: z.enum(['control', 'user']),
  description: z.string(),
});
export type LogicalInterfaceData = z.infer<typeof LogicalInterfaceSchema>;

export const DeviceSchema = z.object({
  id: z.string(),
  brand: z.string(),
  model: z.string(),
  name: z.string(),
  category: DeviceCategorySchema,
  formFactor: FormFactorSchema,
  ruSize: RuSizeSchema.optional(),
  railType: RailTypeSchema.optional(),
  dimensionsMM: DimensionsMmSchema,
  weightKg: z.number().positive().optional(),
  powerInput: z.string(),
  powerW: z.number().nonnegative(),
  powerSource: PowerSourceSchema.optional(),
  passive: z.boolean().optional(),
  ipRating: z.string().optional(),
  tests: z.array(z.string()).optional(),
  shape: DeviceShapeSchema.optional(),
  faces: DeviceFacesSchema.optional(),
  ports: z.array(PortSchema),
  slots: z.array(SlotSchema),
  cardSlots: z.array(CardSlotSchema).optional(),
  trays: z.array(FiberTraySchema).optional(),
  leds: z.array(LedSchema),
  parts: z.array(DevicePartSchema).optional(),
  tourStops: z.array(TourStopSchema).optional(),
  interactions: z.array(DeviceInteractionSchema).optional(),
  simulation: SimulationBlockSchema.optional(),
  testInstrument: TestInstrumentSpecSchema.optional(),
  rack: RackSpecSchema.optional(),
  virtualFunctions: z.array(VirtualFunctionSchema).optional(),
  logicalInterfaces: z.array(LogicalInterfaceSchema).optional(),
  macSerialNote: z.string().optional(),
  cliCommands: z.array(z.string()).optional(),
  useCases: z.array(z.string()),
  typicalIspRole: z.string(),
  datasheetNote: z.string(),
  whatIsIt: z.string(),
  commonFaults: z.array(z.string()),
  quiz: z.array(QuizQuestionSchema).optional(),
  unverified: z.boolean().optional(),
  /** Optional GLB path under /public/models/ */
  modelPath: z.string().optional(),
  /** Procedural builder ID under /src/three/builders/registry.ts */
  builder: z.string().optional(),
});
export type DeviceData = z.infer<typeof DeviceSchema>;

export const BrandSchema = z.object({
  id: z.string(),
  name: z.string(),
  country: z.string(),
  focus: z.string(),
  bangladeshRelevance: z.string(),
});
export type BrandData = z.infer<typeof BrandSchema>;

export const ModuleTypeSchema = z.enum([
  'SFP',
  'SFP+',
  'SFP28',
  'QSFP+',
  'GPON-OLT-SFP',
  'EPON-OLT-SFP',
  'XGS-PON-SFP+',
  'GPON-ONU-STICK',
]);
export type ModuleType = z.infer<typeof ModuleTypeSchema>;

export const ModuleSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: ModuleTypeSchema,
  standard: z.string(),
  speed: z.string(),
  speedGbps: z.number().positive(),
  medium: z.enum(['copper', 'smf', 'mmf']),
  wavelengthTx: z.union([z.number(), z.array(z.number())]).optional(),
  wavelengthRx: z.union([z.number(), z.array(z.number())]).optional(),
  reachKm: z.number().nonnegative(),
  connector: z.string(),
  polish: PolishSchema,
  ddm: z.boolean(),
  temperatureRange: z.string(),
  txPowerDbm: z.tuple([z.number(), z.number()]).optional(),
  rxSensitivityDbm: z.number().optional(),
  overloadDbm: z.number().optional(),
  bidi: z.boolean(),
  ponClass: z.string().optional(),
  whatIsIt: z.string(),
  whereUsedInIsp: z.string(),
  commonFaults: z.array(z.string()),
  unverified: z.boolean().optional(),
});
export type ModuleData = z.infer<typeof ModuleSchema>;

export const CableSchema = z.object({
  id: z.string(),
  name: z.string(),
  brand: z.string().optional(),
  category: z.enum(['utp', 'fiber-patch', 'pigtail', 'drop-cable', 'dac']),
  medium: z.enum(['copper', 'smf', 'mmf', 'dac']),
  fiberStandard: z.string(),
  strands: z.enum(['simplex', 'duplex', 'twisted-pair', 'twinax']),
  connectorA: z.string(),
  connectorB: z.string(),
  polishA: PolishSchema,
  polishB: PolishSchema,
  jacketColor: z.string(),
  maxSpeedGbps: z.number().positive(),
  maxReachM: z.number().positive(),
  attenuationDbPerKm1310: z.number().nonnegative().optional(),
  attenuationDbPerKm1550: z.number().nonnegative().optional(),
  whatIsIt: z.string(),
  whereUsedInIsp: z.string(),
  commonFaults: z.array(z.string()),
  unverified: z.boolean().optional(),
});
export type CableData = z.infer<typeof CableSchema>;

export const ConnectorSchema = z.object({
  id: z.string(),
  name: z.string(),
  medium: z.enum(['copper', 'smf', 'mmf']),
  ferruleDiameterMm: z.number().positive().optional(),
  polish: PolishSchema,
  housingColor: z.string(),
  typicalInsertionLossDb: z.number().nonnegative().optional(),
  returnLossDb: z.number().nonnegative().optional(),
  whatIsIt: z.string(),
  whereUsedInIsp: z.string(),
  commonFaults: z.array(z.string()),
  unverified: z.boolean().optional(),
});
export type ConnectorData = z.infer<typeof ConnectorSchema>;

export const CompatibilityRuleSchema = z.object({
  id: z.string(),
  title: z.string(),
  severity: z.enum(['error', 'warning', 'info']),
  description: z.string(),
  fixSuggestion: z.string(),
});
export type CompatibilityRuleData = z.infer<typeof CompatibilityRuleSchema>;

export const GlossaryEntrySchema = z.object({
  id: z.string(),
  term: z.string(),
  aliases: z.array(z.string()).optional(),
  fullName: z.string(),
  category: z.enum(['optical', 'switching', 'ftth', 'isp', 'copper']),
  definition: z.string(),
  ispContext: z.string(),
});
export type GlossaryEntryData = z.infer<typeof GlossaryEntrySchema>;

export const LessonSceneSchema = z.object({
  mode: z.enum(['part', 'device', 'isp-chain']),
  partId: z
    .enum([
      'rj45-assembly',
      'utp-cable',
      'fiber-cross-section',
      'fiber-connector',
      'patch-cord',
      'transceiver-module',
      'plc-splitter',
      'onu-stick-pcb',
    ])
    .optional(),
  deviceId: z.string().optional(),
  defaultProps: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  cameraHint: z.string(),
});
export type LessonSceneData = z.infer<typeof LessonSceneSchema>;

export const LessonTryItSchema = z.object({
  prompt: z.string(),
  controlType: z.enum([
    'part-polish',
    'bend-radius',
    'sfp-state',
    'device-explode',
    'split-ratio',
    'mc-pair',
    'isp-hop-trace',
  ]),
  hint: z.string(),
});

export const LessonSectionSchema = z.object({
  heading: z.string(),
  body: z.string(),
  keyRule: z.string(),
});

export const LessonSchema = z.object({
  id: z.string(),
  order: z.number().int().positive(),
  title: z.string(),
  subtitle: z.string(),
  durationMin: z.number().int().positive(),
  badgeId: z.string(),
  badgeTitle: z.string(),
  summary: z.string(),
  sections: z.array(LessonSectionSchema).min(2),
  scene: LessonSceneSchema,
  tryIt: LessonTryItSchema,
  quiz: z.array(QuizQuestionSchema).length(3),
});
export type LessonData = z.infer<typeof LessonSchema>;

export const FaultInspectablePartSchema = z.object({
  id: z.string(),
  label: z.string(),
  position: Vector3TupleSchema,
  normal: Vector3TupleSchema.default([0, 1, 0]),
  readingLabel: z.string(),
  status: z.enum(['ok', 'warn', 'fault']),
  observation: z.string(),
  cliCommand: z.string().optional(),
});
export type FaultInspectablePartData = z.infer<typeof FaultInspectablePartSchema>;

export const FaultChoiceSchema = z.object({
  id: z.string(),
  label: z.string(),
  isCorrect: z.boolean(),
  feedback: z.string(),
});

export const FaultScenarioSchema = z.object({
  id: z.string(),
  title: z.string(),
  symptom: z.string(),
  ticketContext: z.string(),
  sceneMode: z.enum(['onu-los', 'link-100m', 'apc-upc-mix', 'sfp-mikrotik']),
  inspectableParts: z.array(FaultInspectablePartSchema).min(2),
  choices: z.array(FaultChoiceSchema).min(3),
  rootCauseExplanation: z.string(),
  nocResolution: z.array(z.string()).min(2),
  badgeId: z.string(),
  badgeTitle: z.string(),
});
export type FaultScenarioData = z.infer<typeof FaultScenarioSchema>;

export const LabPartIdSchema = z.enum([
  'rj45-assembly',
  'utp-cable',
  'fiber-cross-section',
  'fiber-connector',
  'patch-cord',
  'transceiver-module',
  'plc-splitter',
  'onu-stick-pcb',
]);

export const LabPartSpecItemSchema = z.object({
  label: z.string(),
  value: z.string(),
  unverified: z.boolean().optional(),
});

export const LabPartExplodeStepSchema = z.object({
  key: z.string(),
  label: z.string(),
  order: z.number().int().positive(),
});

export const LabPartSnapPointSchema = z.object({
  id: z.string(),
  label: z.string(),
  position: Vector3TupleSchema,
});

export const LabPartHotspotSchema = z.object({
  id: z.string(),
  partKey: z.string(),
  label: z.string(),
  kind: z.enum(['port', 'slot', 'led', 'hardware']),
  position: Vector3TupleSchema,
  normal: Vector3TupleSchema.default([0, 1, 0]),
  zoomDistanceMm: z.number().positive(),
  dimensionLabelMm: z.string(),
  whatIsIt: z.string(),
  whereUsedInIsp: z.string(),
  specs: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
  commonFaults: z.array(z.string()),
  unverified: z.boolean().optional(),
});

export const LabPartDefinitionSchema = z.object({
  id: LabPartIdSchema,
  title: z.string(),
  subtitle: z.string(),
  category: z.enum(['copper', 'optical', 'transceiver', 'passive', 'cpe']),
  scaleMm: z.number().positive(),
  cameraDistanceFactor: z.number().positive(),
  defaultProps: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
  whatIsIt: z.string(),
  whereUsedInIsp: z.string(),
  howToIdentify: z.array(z.string()).min(2),
  specs: z.array(LabPartSpecItemSchema).min(2),
  commonFaults: z.array(z.string()).min(1),
  explodeSequence: z.array(LabPartExplodeStepSchema).min(2),
  snapPoints: z.array(LabPartSnapPointSchema).min(2),
  walkthroughType: z.enum(['rj45-crimp', 'fusion-splice', 'pigtail-term']).nullable(),
  sectionCutDefaults: z.object({
    axis: z.enum(['x', 'y', 'z']),
    rangeMm: z.tuple([z.number(), z.number()]),
    defaultOffsetMm: z.number(),
  }),
  hotspots: z.array(LabPartHotspotSchema).min(2),
  quiz: z.array(QuizQuestionSchema).min(2),
  unverified: z.boolean().optional(),
});
export type LabPartJsonData = z.infer<typeof LabPartDefinitionSchema>;

