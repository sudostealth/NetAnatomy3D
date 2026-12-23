import { z } from 'zod';

export const LayerNumberSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6),
  z.literal(7),
]);

export type LayerNumber = z.infer<typeof LayerNumberSchema>;

export const LayerModelIdSchema = z.enum(['osi', 'hybrid', 'tcpip']);
export type LayerModelId = z.infer<typeof LayerModelIdSchema>;

export const BoundaryNoteSchema = z.object({
  item: z.string().min(1),
  classification: z.literal('boundary case'),
  layers: z.array(LayerNumberSchema).min(2),
  explanation: z.string().min(1),
});

export const LayerFaultCardSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  symptom: z.string().min(1),
  likelyCause: z.string().min(1),
  checkTool: z.string().min(1),
  missionCategory: z.enum(['optical', 'pon', 'l2', 'l3', 'service', 'power', 'performance']),
});

export const LayerCliCommandSchema = z.object({
  vendor: z.enum(['RouterOS', 'OLT CLI', 'Cisco IOS', 'Diagnostic']),
  command: z.string().min(1),
  purpose: z.string().min(1),
});

export const LayerComponentItemSchema = z.object({
  name: z.string().min(1),
  kind: z.enum(['connector', 'port', 'optic', 'medium', 'header', 'trailer', 'mechanism', 'server']),
  detail: z.string().min(1),
});

export const LayerDefinitionSchema = z.object({
  number: LayerNumberSchema,
  code: z.enum(['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7']),
  name: z.string().min(1),
  shortName: z.string().min(1),
  colorToken: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  tcpipGroup: z.enum(['link', 'internet', 'transport', 'application']),
  hybridGroup: z.enum(['physical', 'data-link', 'network', 'transport', 'application']),
  pdu: z.string().min(1),
  addressing: z.string().min(1),
  purpose: z.string().min(1),
  functions: z.array(z.string().min(1)).min(3),
  protocols: z.array(z.string().min(1)).min(2),
  standards: z.array(z.string().min(1)).min(1),
  ispExamples: z.array(z.string().min(1)).min(2),
  components: z.array(LayerComponentItemSchema).min(2),
  faults: z.array(LayerFaultCardSchema).min(2),
  testTools: z.array(z.string().min(1)).min(1),
  cliCommands: z.array(LayerCliCommandSchema).min(2),
  relatedLessons: z.array(z.string().min(1)),
  boundaryNotes: z.array(BoundaryNoteSchema).default([]),
  headerIds: z.array(z.string().min(1)).default([]),
});

export type LayerDefinition = z.infer<typeof LayerDefinitionSchema>;

export const ModelGroupDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  layers: z.array(LayerNumberSchema).min(1),
  pdu: z.string().min(1),
  summary: z.string().min(1),
});

export const LayersLocaleDocSchema = z.object({
  standardNote: z.string().min(1),
  layers: z.array(LayerDefinitionSchema).length(7),
  models: z.object({
    osi: z.object({
      title: z.string().min(1),
      standard: z.string().min(1),
      groups: z.array(ModelGroupDefSchema).length(7),
    }),
    hybrid: z.object({
      title: z.string().min(1),
      standard: z.string().min(1),
      groups: z.array(ModelGroupDefSchema).length(5),
    }),
    tcpip: z.object({
      title: z.string().min(1),
      standard: z.string().min(1),
      groups: z.array(ModelGroupDefSchema).length(4),
    }),
  }),
});

export type LayersLocaleDoc = z.infer<typeof LayersLocaleDocSchema>;

export const HeaderFieldSchema = z.object({
  name: z.string().min(1),
  bits: z.string().min(1),
  example: z.string().min(1),
  explanation: z.string().min(1),
  explanationBn: z.string().min(1),
  rewriteOnHop: z.boolean().default(false),
});

export const ProtocolHeaderSpecSchema = z.object({
  id: z.string().min(1),
  layer: LayerNumberSchema,
  name: z.string().min(1),
  standard: z.string().min(1),
  isTrailer: z.boolean().default(false),
  summary: z.string().min(1),
  summaryBn: z.string().min(1),
  fields: z.array(HeaderFieldSchema).min(2),
});

export type ProtocolHeaderSpec = z.infer<typeof ProtocolHeaderSpecSchema>;

export const DeviceLayerMapEntrySchema = z.object({
  deviceId: z.string().min(1),
  deepestLayer: LayerNumberSchema,
  layers: z.array(LayerNumberSchema).min(1),
  role: z.string().min(1),
  roleBn: z.string().min(1),
  highlightTarget: z.string().min(1),
  boundaryCase: z.boolean().default(false),
  boundaryNote: z.string().optional(),
  boundaryNoteBn: z.string().optional(),
  layerCliHint: z.string().optional(),
});

export type DeviceLayerMapEntry = z.infer<typeof DeviceLayerMapEntrySchema>;

export const LayerQuizQuestionSchema = z.object({
  id: z.string().min(1),
  layer: LayerNumberSchema,
  kind: z.enum(['device', 'pdu', 'header', 'fault', 'protocol']),
  question: z.string().min(1),
  questionBn: z.string().min(1),
  options: z.tuple([z.string(), z.string(), z.string(), z.string()]),
  optionsBn: z.tuple([z.string(), z.string(), z.string(), z.string()]),
  correctIndex: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  explanation: z.string().min(1),
  explanationBn: z.string().min(1),
});

export type LayerQuizQuestion = z.infer<typeof LayerQuizQuestionSchema>;

export const DragDropChallengeItemSchema = z.object({
  id: z.string().min(1),
  deviceId: z.string().min(1),
  label: z.string().min(1),
  labelBn: z.string().min(1),
  correctLayer: LayerNumberSchema,
  reason: z.string().min(1),
  reasonBn: z.string().min(1),
});

export type DragDropChallengeItem = z.infer<typeof DragDropChallengeItemSchema>;

export const LayerToolIdSchema = z.enum([
  'opm',
  'cable-tester',
  'mac-table',
  'arp-route',
  'ping',
  'traceroute',
  'tcp-connect',
  'pppoe-log',
  'dns-lookup',
]);

export type LayerToolId = z.infer<typeof LayerToolIdSchema>;

export const TroubleshootTicketSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  titleBn: z.string().min(1),
  symptom: z.string().min(1),
  symptomBn: z.string().min(1),
  correctLayer: LayerNumberSchema,
  acceptedMethod: z.enum(['bottom-up', 'divide-and-conquer']),
  faultKey: z.enum([
    'no_link_light',
    'link_up_no_ip',
    'ping_works_web_fails',
    'intermittent_drops',
    'slow_downloads',
    'pppoe_auth_fails',
    'dns_fails',
  ]),
  recommendedTools: z.array(LayerToolIdSchema).min(2),
  explanation: z.string().min(1),
  explanationBn: z.string().min(1),
  missionRefId: z.string().optional(),
});

export type TroubleshootTicket = z.infer<typeof TroubleshootTicketSchema>;

export const LayersQuizzesFileSchema = z.object({
  questions: z.array(LayerQuizQuestionSchema).min(35),
  dragDrop: z.array(DragDropChallengeItemSchema).min(8),
  tickets: z.array(TroubleshootTicketSchema).min(7),
});

export type LayersQuizzesFile = z.infer<typeof LayersQuizzesFileSchema>;

export interface LayersDataset {
  en: LayersLocaleDoc;
  bn: LayersLocaleDoc;
  headers: ProtocolHeaderSpec[];
  devices: DeviceLayerMapEntry[];
  quizzes: LayersQuizzesFile;
}
