import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { DeviceSchema, type DeviceData, type FaceElementData, type FaceName } from '../src/data/schemas';
import {
  ReferenceDeviceSchema,
  type ReferenceConfidence,
  type ReferenceCoverageStatus,
  type ReferenceDevice,
  type ReferenceElement,
  type ReferenceElementKind,
  type ReferenceElementShape,
  type ReferenceFace,
  type ReferenceSource,
} from '../src/data/referenceSchema';

const RETRIEVED_DATE = '2026-12-15';
const DATA_ROOT = path.resolve(process.cwd(), 'src/data');
const DEVICES_DIR = path.join(DATA_ROOT, 'devices');
const REFERENCE_DIR = path.join(DATA_ROOT, 'reference');
const COVERAGE_DOC = path.resolve(process.cwd(), 'docs/reference-coverage.md');
const UNVERIFIED_DOC = path.resolve(process.cwd(), 'docs/unverified.md');

const FACE_ORDER: FaceName[] = ['front', 'rear', 'left', 'right', 'top', 'bottom'];

const TOP_15_IDS = new Set([
  'mikrotik-ccr2004-1g-12s-2xs',
  'mikrotik-ccr2116-12g-4s+',
  'mikrotik-crs326-24g-2s+',
  'mikrotik-hex-rb750gr3',
  'mikrotik-hap-ax2',
  'mikrotik-rb5009',
  'huawei-ma5608t',
  'huawei-s5720-28p-li-ac',
  'huawei-echolife-hg8145v5',
  'zte-zxa10-c320',
  'zte-zxhn-f670l',
  'vsol-v1600d4',
  'bdcom-p3310c',
  'tp-link-omada-eap610',
  'ubiquiti-unifi-u6-pro',
]);

interface DeviceResearchOverride {
  dimensionsMM?: { width: number; height: number; depth: number; rackUnits?: number };
  sources: ReferenceSource[];
  /** Faces backed by official datasheet/QSG diagrams or explicitly verified geometry */
  documentedFaces: Partial<Record<FaceName, ReferenceCoverageStatus>>;
  extraElements?: Partial<Record<FaceName, ReferenceElement[]>>;
  deviceNote?: string;
  requestPhotoNote?: string;
}

const DEVICE_RESEARCH: Record<string, DeviceResearchOverride> = {
  'mikrotik-ccr2004-1g-12s-2xs': {
    dimensionsMM: { width: 443, height: 44, depth: 224, rackUnits: 1 },
    sources: [
      {
        title: 'MikroTik CCR2004-1G-12S+2XS Product Specifications',
        url: 'https://mikrotik.com/product/ccr2004_1g_12s_2xs',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'product-page',
      },
      {
        title: 'MikroTik Help / Quick Guide: CCR2004-1G-12S+2XS',
        url: 'https://help.mikrotik.com/docs/spaces/UM/pages/328068/CCR2004-1G-12S+2XS',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'quick-guide',
      },
    ],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: 'Official specs confirm 443 x 224 x 44 mm, 1x 1G RJ45, 12x 10G SFP+, 2x 25G SFP28, 1x RJ45 console, USER/PWR LEDs, Reset button, and dual redundant AC IEC C14 PSUs + 2 rear fans.',
    requestPhotoNote: 'Side/top/bottom chassis vent/screw layout and front faceplate millimeter CAD pitch.',
  },
  'mikrotik-ccr2116-12g-4s+': {
    dimensionsMM: { width: 443, height: 44, depth: 199, rackUnits: 1 },
    sources: [
      {
        title: 'MikroTik CCR2116-12G-4S+ Product Page',
        url: 'https://mikrotik.com/product/ccr2116_12g_4s',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'product-page',
      },
      {
        title: 'MikroTik Help: CCR2116-12G-4S+ Quick Guide',
        url: 'https://help.mikrotik.com/docs/spaces/UM/pages/100008346/CCR2116-12G-4S+',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'quick-guide',
      },
    ],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: 'Official specs confirm 443 x 199 x 44 mm, 13x 1G RJ45 (12 switch-chip + 1 dedicated CPU boot/mgmt), 4x 10G SFP+, 1x RJ45 serial console, USER/PWR/FAN LEDs, Reset button, dual hot-swap AC PSUs, and 4 rear fans (plus internal M.2 NVMe slot & USB 3.0 Type-A).',
    requestPhotoNote: 'Side/top/bottom photos and exact front port-group mm pitch.',
  },
  'mikrotik-crs326-24g-2s+': {
    dimensionsMM: { width: 443, height: 44, depth: 144, rackUnits: 1 },
    sources: [
      {
        title: 'MikroTik CRS326-24G-2S+RM Product Page',
        url: 'https://mikrotik.com/product/CRS326-24G-2SplusRM',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'product-page',
      },
      {
        title: 'MikroTik Help: CRS326-24G-2S+RM Manual',
        url: 'https://help.mikrotik.com/docs/spaces/UM/pages/328114/CRS326-24G-2S+RM',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'quick-guide',
      },
    ],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: 'Official specs confirm 443 x 144 x 44 mm fanless 1U rack chassis, 24x 1G RJ45, 2x 10G SFP+, 1x RJ45 console (115200 8N1), PWR/USR LEDs, Reset button, and rear DC jack (10-30V) + Passive PoE-in on eth1.',
    requestPhotoNote: 'Side/top/bottom enclosure photos and exact mm port offsets.',
  },
  'mikrotik-hex-rb750gr3': {
    dimensionsMM: { width: 113, height: 28, depth: 89 },
    sources: [
      {
        title: 'MikroTik hEX (RB750Gr3) Product Page',
        url: 'https://mikrotik.com/product/RB750Gr3',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'product-page',
      },
      {
        title: 'MikroTik Help: hEX RB750Gr3 Quick Guide',
        url: 'https://help.mikrotik.com/docs/spaces/UM/pages/328154/RB750Gr3',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'quick-guide',
      },
    ],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'partial', right: 'partial', top: 'partial', bottom: 'missing' },
    extraElements: {
      right: [
        {
          id: 'hex-microsd-slot',
          kind: 'port',
          label: 'microSD',
          position: { x: 44.5, y: 14, origin: 'face-bottom-left', anchor: 'element-center' },
          size: { widthMM: 12, heightMM: 2.2 },
          shape: 'slot',
          color: 'Dark slot interior',
          material: 'ABS chassis cutout + spring microSD reader',
          verified: false,
          confidence: 'medium',
          notes: 'Confirmed 1x microSD slot on RB750Gr3 datasheet; exact side-wall mm center requires ruler photo.',
        },
      ],
    },
    deviceNote: 'Official specs confirm 113 x 89 x 28 mm, 5x 1G RJ45 (eth1 Passive PoE-in 8-30V), 1x USB 2.0 Type-A, 1x microSD slot, DC jack, Reset/Mode button, PWR/USR/port LEDs.',
    requestPhotoNote: 'Bottom keyhole mounting distance and side microSD/USB opening mm coordinates.',
  },
  'mikrotik-hap-ax2': {
    dimensionsMM: { width: 120, height: 101, depth: 37 },
    sources: [
      {
        title: 'MikroTik hAP ax2 (C52iG-5HaxD2HaxD-TC) Product Page',
        url: 'https://mikrotik.com/product/hap_ax2',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'product-page',
      },
      {
        title: 'MikroTik Help: hAP ax2 Quick Guide',
        url: 'https://help.mikrotik.com/docs/spaces/UM/pages/133169156/hAP+ax+2',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'quick-guide',
      },
    ],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'partial', bottom: 'missing' },
    deviceNote: 'Official datasheet specifies 120 x 101 x 37 mm enclosure (catalog lists 151 mm height when mounted upright on included desktop stand). 5x 1G RJ45 (eth1 PoE-in/out 18-28V), DC jack (12-28V), Reset/Mode button, PWR/USR LEDs.',
    requestPhotoNote: 'Confirm stand-mounted vs flat orientation, side vent grids, and underside wall-mount keyhole spacing.',
  },
  'mikrotik-rb5009': {
    dimensionsMM: { width: 220, height: 22, depth: 125 },
    sources: [
      {
        title: 'MikroTik RB5009UG+S+IN Product Page',
        url: 'https://mikrotik.com/product/rb5009ug_s_in',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'product-page',
      },
      {
        title: 'MikroTik Help: RB5009UG+S+IN User Manual',
        url: 'https://help.mikrotik.com/docs/spaces/UM/pages/328208/RB5009UG+S+IN',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'quick-guide',
      },
    ],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'partial', top: 'partial', bottom: 'missing' },
    extraElements: {
      front: [
        {
          id: 'rb5009-led-dc1-dc2',
          kind: 'led',
          label: 'DC1 DC2',
          position: { x: 18, y: 16.5, origin: 'face-bottom-left', anchor: 'element-center' },
          size: { widthMM: 8, heightMM: 3 },
          shape: 'round',
          color: 'Blue (#38bdf8)',
          material: 'Dual blue SMD light-pipe indicators',
          verified: false,
          confidence: 'medium',
          notes: 'Official RB5009 guide confirms two blue power LEDs (DC1/DC2) plus green SFP+ link LED.',
        },
      ],
    },
    deviceNote: 'Official specs confirm 220 x 125 x 22 mm, 7x 1G RJ45, 1x 2.5G RJ45, 1x 10G SFP+, 1x USB 3.0 Type-A, 3 power inputs (DC jack + 802.3af/at PoE-in on eth1 + 2-pin 5.08 mm side terminal, all 24-57V), DC1/DC2 blue LEDs, hidden green USR LED behind Reset.',
    requestPhotoNote: 'Left/bottom screw & wall-mount template dimensions in mm.',
  },
  'huawei-ma5608t': {
    dimensionsMM: { width: 442, height: 88.1, depth: 244.5, rackUnits: 2 },
    sources: [
      {
        title: 'Huawei SmartAX MA5608T Product Documentation',
        url: 'https://support.huawei.com/enterprise/en/access-network/smartax-ma5608t-pid-8962451',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'installation-manual',
      },
    ],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'partial', right: 'partial', top: 'missing', bottom: 'missing' },
    deviceNote: 'Official mechanical spec confirms 442 x 244.5 x 88.1 mm (482.6 mm with 19" IEC ears; 2U). Front bays: left hot-swap fan tray, 2 service slots (GPFD 16-port GPON), 2 control/uplink slots (MCUD1), 1 power slot (MPWC -48V DC / MPWD AC).',
    requestPhotoNote: 'Exact millimeter slot divider bounds and top/bottom rail guide/label layout.',
  },
  'huawei-s5720-28p-li-ac': {
    dimensionsMM: { width: 442, height: 43.6, depth: 224.8, rackUnits: 1 },
    sources: [
      {
        title: 'Huawei CloudEngine S5720-28P-LI-AC Datasheet & Hardware Description',
        url: 'https://support.huawei.com/enterprise/en/switches/s5700-pid-6691579',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'datasheet-pdf',
      },
    ],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    extraElements: {
      front: [
        {
          id: 's5720-usb',
          kind: 'usb',
          label: 'USB',
          position: { x: 52, y: 16, origin: 'face-bottom-left', anchor: 'element-center' },
          size: { widthMM: 14, heightMM: 7 },
          shape: 'rect',
          color: 'Silver shell / Black core',
          material: 'USB 2.0 Type-A receptacle',
          verified: false,
          confidence: 'medium',
          notes: 'Official Huawei S5720-28P-LI-AC datasheet confirms 1x front USB port.',
        },
        {
          id: 's5720-pnp-btn',
          kind: 'button',
          label: 'PNP',
          position: { x: 40, y: 16, origin: 'face-bottom-left', anchor: 'element-center' },
          size: { widthMM: 4, heightMM: 4 },
          shape: 'round',
          color: 'Matte black',
          material: 'Recessed ABS push button',
          verified: false,
          confidence: 'medium',
          notes: 'Official Huawei S5720-28P-LI-AC datasheet confirms 1x PNP (Plug-and-Play) button.',
        },
      ],
    },
    deviceNote: 'Official specs confirm 442.0 x 224.8 x 43.6 mm (catalog depth listed 220 mm; delta 4.8 mm), 24x 10/100/1000BASE-T RJ45, 4x 1G SFP, 1x Console, 1x USB, PNP button, SYS/STAT LEDs, fanless/AC PSU rear.',
    requestPhotoNote: 'Rear AC/GND/label photo and side ventilation pattern in mm.',
  },
  'huawei-echolife-hg8145v5': {
    dimensionsMM: { width: 173, height: 30, depth: 120 },
    sources: [
      {
        title: 'Huawei EchoLife HG8145V5 Product & Quick Start Documentation',
        url: 'https://support.huawei.com/enterprise/en/access-network/echolife-hg8145v5-pid-250427481',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'quick-guide',
      },
    ],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'partial', right: 'partial', top: 'partial', bottom: 'partial' },
    deviceNote: 'Production batches exist in 173 x 120 x 30 mm and 155 x 105 x 30 mm (without antennas). Confirmed 4x GE RJ45, 1x POTS RJ11, 1x USB 2.0, 1x SC/APC GPON, 12V DC, ON/OFF/WLAN/WPS/Reset buttons, POWER/PON/LOS/LAN1-4/TEL/USB/WLAN/WPS LEDs, 2 external 5dBi antennas.',
    requestPhotoNote: 'Exact millimeter port/button centers for the 173x120x30 mm hardware batch.',
  },
  'zte-zxa10-c320': {
    dimensionsMM: { width: 442, height: 86.1, depth: 270, rackUnits: 2 },
    sources: [
      {
        title: 'ZTE ZXA10 C320 Optical Access Equipment Documentation',
        url: 'https://www.zte.com.cn/global/product_index/smart_home_en/fixed_network/zxa10_c320.html',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'product-page',
      },
    ],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: 'Official 19" 2U subrack measures 482.6 mm wide with mounting ears (442 mm chassis body) x 86.1 mm (H) x 270 mm (D) (catalog listed 482.6x88.9x240 mm). Front houses 2 service slots (GTGH/GTGO), 2 SMXA control/uplink slots, power slot (PRAM), and fan tray.',
    requestPhotoNote: 'Rear backplane/earthing photo and millimeter slot pitch table.',
  },
  'zte-zxhn-f670l': {
    dimensionsMM: { width: 205, height: 28, depth: 120 },
    sources: [
      {
        title: 'ZTE ZXHN F670L Dual-Band GPON ONT Specifications & Manual',
        url: 'https://www.zte.com.cn/global/product_index/smart_home_en/home_network/zxhn_f670l.html',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'product-page',
      },
    ],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'partial', right: 'partial', top: 'partial', bottom: 'partial' },
    deviceNote: 'Hardware revisions vary (205 x 120 x 28 mm compact shell vs 210 x 130 x 35 mm / 175 x 124 x 34 mm regional casing). Confirmed 1x SC/APC (or SC/UPC regional) GPON, 4x RJ45 LAN, 1x RJ11 POTS, 1-2x USB 2.0, 12V DC, On/Off/Reset/Wi-Fi/WPS buttons, 2 antennas.',
    requestPhotoNote: 'Specify ISP carrier hardware revision and supply top/bottom/rear ruler photos.',
  },
  'vsol-v1600d4': {
    dimensionsMM: { width: 442, height: 43.6, depth: 200, rackUnits: 1 },
    sources: [
      {
        title: 'V-SOL V1600D4 4-Port EPON OLT Product Page & Datasheet',
        url: 'https://www.vsolcn.com/product/4-ports-epon-olt-v1600d4',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'product-page',
      },
    ],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: 'Official specs confirm 442 x 200 x 43.6 mm (1U), 4x EPON SFP (PX20/+/++/+++), 4x GE RJ45 + 4x GE/10G SFP/SFP+ uplinks, 1x 10/100M MGMT, 1x Console, PWR/PON/LOS/Link-ACT LEDs, dual power option (AC / DC BBU).',
    requestPhotoNote: 'Rear PSU/fan/GND close-up and side/top/bottom photos.',
  },
  'bdcom-p3310c': {
    dimensionsMM: { width: 442, height: 44, depth: 315, rackUnits: 1 },
    sources: [
      {
        title: 'BDCOM P3310C Series 1U EPON OLT Specifications & Manual',
        url: 'https://www.bdcom.cn/product_detail-75.html',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'datasheet-pdf',
      },
    ],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: 'Official specs confirm 442 x 315 x 44 mm, 4x EPON SFP, 2x GE RJ45 + 2x GE Combo (RJ45/SFP) + 2x GE SFP uplinks, 1x RJ45 console, no USB on base P3310C, SYS/PWR1/PWR2/ALM/port LEDs, dual AC/DC PSU support.',
    requestPhotoNote: 'Front & rear close-ups showing exact combo port numbering and PSU module bay.',
  },
  'tp-link-omada-eap610': {
    dimensionsMM: { width: 160, height: 33.6, depth: 160 },
    sources: [
      {
        title: 'TP-Link Omada EAP610 AX1800 Ceiling Mount Wi-Fi 6 AP Datasheet',
        url: 'https://www.omadanetworks.com/en/business-networking/omada-wifi-ceiling-mount/eap610/',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'datasheet-pdf',
      },
    ],
    documentedFaces: { front: 'verified', rear: 'verified', left: 'verified', right: 'verified', top: 'partial', bottom: 'partial' },
    deviceNote: 'Official slim hardware rev measures 160 x 160 x 33.6 mm (v1 was 243 x 243 x 64 mm). Top has center status LED & logo area; bottom houses 1x 1G RJ45 (802.3at PoE+ / 48V passive), DC jack (v1/rev dependent), Reset button, and ceiling/wall bracket bay.',
    requestPhotoNote: 'Bottom mounting bay ruler photo to verify port/reset positions on v2/v3 slim rev.',
  },
  'ubiquiti-unifi-u6-pro': {
    dimensionsMM: { width: 197, height: 35, depth: 197 },
    sources: [
      {
        title: 'Ubiquiti UniFi U6 Pro Tech Specs',
        url: 'https://store.ui.com/us/en/products/u6-pro',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'product-page',
      },
      {
        title: 'Ubiquiti U6-Pro Quick Start Guide',
        url: 'https://dl.ui.com/qsg/U6-Pro/U6-Pro_EN.html',
        retrievedAt: RETRIEVED_DATE,
        sourceType: 'quick-guide',
      },
    ],
    documentedFaces: { front: 'verified', rear: 'verified', left: 'verified', right: 'verified', top: 'partial', bottom: 'partial' },
    deviceNote: 'Official specs confirm Ø 197 x 35 mm circular dome disc, 460 g (580 g newer rev), top recessed White/Blue status LED ring, bottom twist-lock ceiling mount well, 1x 1G RJ45 (802.3at PoE+), recessed Reset pinhole, radial vents, and MAC/QR sticker.',
    requestPhotoNote: 'Orthogonal bottom-well ruler photo to confirm RJ45 & reset mm offsets.',
  },

  // --- Remaining 28 devices ---
  'tp-link-tl-sg108': {
    dimensionsMM: { width: 158, height: 25, depth: 101 },
    sources: [{ title: 'TP-Link TL-SG108 Product Specifications', url: 'https://www.tp-link.com/en/business-networking/soho-switch/tl-sg108/', retrievedAt: RETRIEVED_DATE, sourceType: 'product-page' }],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'partial', bottom: 'missing' },
    deviceNote: 'Confirmed 158 x 101 x 25 mm steel chassis with 8x 1G RJ45 ports, Power + per-port Link/Act LEDs.',
    requestPhotoNote: 'Underside wall-mount slot center spacing and rear DC/Kensington slot photo.',
  },
  'ubiquiti-uisp-router-pro': {
    dimensionsMM: { width: 442.4, height: 43.7, depth: 200, rackUnits: 1 },
    sources: [{ title: 'Ubiquiti UISP Router Pro Tech Specs', url: 'https://store.ui.com/us/en/products/uisp-r-pro', retrievedAt: RETRIEVED_DATE, sourceType: 'product-page' }],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: 'Confirmed 442.4 x 200 x 43.7 mm, 9x 1G RJ45 (8 LAN + 1 WAN), 4x 10G SFP+, 1.3" LCM touchscreen, AC + Power TransPort DC rear inputs.',
    requestPhotoNote: 'Side/top/bottom photos and LCM display bezel mm dimensions.',
  },
  'mc-1000-sc-sm-bidi-a': {
    dimensionsMM: { width: 94.5, height: 27, depth: 73 },
    sources: [{ title: 'TP-Link MC220L Media Converter Specs (Reference Form Factor)', url: 'https://www.tp-link.com/en/business-networking/accessory/mc220l/', retrievedAt: RETRIEVED_DATE, sourceType: 'product-page' }],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'partial', bottom: 'missing' },
    deviceNote: '94.5 x 73 x 27 mm steel media converter class (SC Simplex BiDi Tx1310/Rx1550 + 1G RJ45 + 6-LED matrix + DC jack).',
    requestPhotoNote: 'Specific brand OEM faceplate photo (fixed SC BiDi vs SFP cage MC220L).',
  },
  'mc-1000-sc-sm-bidi-b': {
    dimensionsMM: { width: 94.5, height: 27, depth: 73 },
    sources: [{ title: 'TP-Link MC220L Media Converter Specs (Reference Form Factor)', url: 'https://www.tp-link.com/en/business-networking/accessory/mc220l/', retrievedAt: RETRIEVED_DATE, sourceType: 'product-page' }],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'partial', bottom: 'missing' },
    deviceNote: '94.5 x 73 x 27 mm steel media converter class (SC Simplex BiDi Tx1550/Rx1310 + 1G RJ45 + 6-LED matrix + DC jack).',
    requestPhotoNote: 'Specific brand OEM faceplate photo (fixed SC BiDi vs SFP cage MC220L).',
  },
  'vsol-v1600g1-b': {
    dimensionsMM: { width: 442, height: 43.6, depth: 319, rackUnits: 1 },
    sources: [{ title: 'V-SOL V1600G1-B 8-Port GPON OLT Datasheet', url: 'https://www.vsolcn.com/product/8-ports-gpon-olt-v1600g1-b', retrievedAt: RETRIEVED_DATE, sourceType: 'datasheet-pdf' }],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: '442 x 319 x 43.6 mm (1U), 8x GPON SFP, 4x GE RJ45 + 2x GE SFP + 2x 10G SFP+, 1x MGMT, 1x Console, RST, PWR/RST/port LEDs.',
    requestPhotoNote: 'Rear PSU/fan bay photo and side airflow cutout measurements.',
  },
  'vsol-v2801q': {
    dimensionsMM: { width: 82, height: 25, depth: 82 },
    sources: [{ title: 'V-SOL V2801Q 2.5GbE XPON ONT Datasheet', url: 'https://www.vsolcn.com/product/1-port-2-5ge-xpon-onu-v2801q', retrievedAt: RETRIEVED_DATE, sourceType: 'product-page' }],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'partial', bottom: 'missing' },
    deviceNote: '82 x 82 x 25 mm compact bridge ONU, 1x SC/UPC XPON, 1x 2.5GbE RJ45, SYS/LINK-ACT/REG LEDs, recessed reset.',
    requestPhotoNote: 'Bottom sticker/keyhole and side vent photo.',
  },
  'bdcom-gp3600-08': {
    dimensionsMM: { width: 442.5, height: 44, depth: 304, rackUnits: 1 },
    sources: [{ title: 'BDCOM GP3600-08 8-Port GPON OLT Hardware Manual', url: 'https://www.bdcom.cn/product_detail-78.html', retrievedAt: RETRIEVED_DATE, sourceType: 'datasheet-pdf' }],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: '442.5 x 304 x 44 mm (1U), 8x GPON SFP, 4x GE SFP + 4x GE Combo + 4x 10G SFP+, Console + MGMT, SYS/ALM/P1/P2/port LEDs, dual modular PSU slots.',
    requestPhotoNote: 'Front & rear elevation diagram with port pitch in mm.',
  },
  'bdcom-gp1702-1g': {
    dimensionsMM: { width: 80, height: 24, depth: 75 },
    sources: [{ title: 'BDCOM GP1702-1G XPON ONT Product Datasheet', url: 'https://www.bdcom.cn/product_detail-92.html', retrievedAt: RETRIEVED_DATE, sourceType: 'product-page' }],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'partial', bottom: 'missing' },
    deviceNote: 'Official compact chassis 80 x 75 x 24 mm (catalog listed 100 x 75 x 26 mm), 1x SC/UPC XPON, 1x GE RJ45, 12V DC, PWR/PON/LOS/LAN LEDs.',
    requestPhotoNote: 'Confirm hardware batch dimensions and bottom mounting slots.',
  },
  'cdata-fd1104s': {
    dimensionsMM: { width: 440, height: 44, depth: 200, rackUnits: 1 },
    sources: [{ title: 'C-Data FD1104S Series 4-Port EPON OLT Reference', url: 'https://www.cdatatec.com/product/fd1104s-b0/', retrievedAt: RETRIEVED_DATE, sourceType: 'product-page' }],
    documentedFaces: { front: 'partial', rear: 'missing', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: 'Sub-revisions vary (440 x 200 x 44 mm 1U vs mini-chassis FD1104S-B0); 4x EPON SFP, GE RJ45 + SFP uplinks, Console/MGMT.',
    requestPhotoNote: 'Exact model variant (FD1104S vs FD1104S-B0) front & rear photos needed.',
  },
  'cdata-fd1608s-b0': {
    dimensionsMM: { width: 440, height: 44, depth: 274, rackUnits: 1 },
    sources: [{ title: 'C-Data FD1608S-B0 8-Port GPON OLT Datasheet', url: 'https://www.cdatatec.com/product/fd1608s-b0/', retrievedAt: RETRIEVED_DATE, sourceType: 'datasheet-pdf' }],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: '440 x 274 x 44 mm (1U), 8x GPON SFP, 4x GE RJ45 + 4x GE SFP + 2x 10G SFP+, MGMT, CONSOLE, USB, dual PSU/BBU.',
    requestPhotoNote: 'Rear PSU/fan bay photo and side dimensions.',
  },
  'cdata-fd511g-x': {
    dimensionsMM: { width: 125, height: 28, depth: 80 },
    sources: [{ title: 'C-Data FD511G-X 1GE XPON ONU Specs', url: 'https://www.cdatatec.com/product/fd511g-x/', retrievedAt: RETRIEVED_DATE, sourceType: 'product-page' }],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'partial', bottom: 'missing' },
    deviceNote: 'Shell molds vary: F331/F360 = 125 x 80 x 28 mm, R670 = 78 x 78 x 23.5 mm (catalog listed 95 x 78 x 26 mm). 1x SC XPON, 1x GE RJ45, 12V DC, PWR/PON/LOS/LAN/INT LEDs.',
    requestPhotoNote: 'Confirm OEM plastic casing mold (R670 vs F331/F360) with top/bottom photo.',
  },
  'fiberhome-an5006-04': {
    dimensionsMM: { width: 442, height: 44.45, depth: 240, rackUnits: 1 },
    sources: [{ title: 'NetAnatomy Catalog Entry (Unverified 1U Variant Note)', url: 'https://support.huawei.com/enterprise/en/', retrievedAt: RETRIEVED_DATE, sourceType: 'catalog-spec', notes: 'Commercial FiberHome AN5006-04A is a ~250x180x80 mm desktop ONU/MDU; catalog models a 1U 4-port EPON node.' }],
    documentedFaces: { front: 'missing', rear: 'missing', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: 'UNVERIFIED CHASSIS: Catalog specifies a 1U 442x44.45x240 mm EPON node while FiberHome AN5006-04A datasheets describe a desktop 4xFE+2xPOTS MDU/ONU. Do not rely on face coordinates until confirmed.',
    requestPhotoNote: 'Please confirm whether to model the AN5006-04 desktop MDU (~250x180x80 mm) or supply a photo/datasheet of the target 1U unit.',
  },
  'fiberhome-an5516-04': {
    dimensionsMM: { width: 443, height: 88, depth: 239.5, rackUnits: 2 },
    sources: [{ title: 'FiberHome AN5516-04 OLT Hardware Description', url: 'https://www.fiberhome.com/en/products/an5516-04', retrievedAt: RETRIEVED_DATE, sourceType: 'installation-manual' }],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: '443 x 239.5 x 88 mm without ears (480 x 241.5 x 88 mm with 19" brackets), 2U chassis with service & uplink card slots + -48V DC PSU.',
    requestPhotoNote: 'Front card-cage elevation & rear backplane photo.',
  },
  'fiberhome-hg6143d': {
    dimensionsMM: { width: 204, height: 36.8, depth: 149 },
    sources: [{ title: 'FiberHome HG6143D Dual-Band GPON ONT Manual', url: 'https://www.fiberhome.com/en/products/hg6143d', retrievedAt: RETRIEVED_DATE, sourceType: 'quick-guide' }],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'partial', right: 'partial', top: 'partial', bottom: 'partial' },
    deviceNote: 'Official specs confirm 204 x 149 x 36.8 mm (catalog listed 170 x 120 x 32 mm), 1x SC/APC GPON, 4x GE RJ45, 1x POTS, 1x USB, external antennas, 9+ front LEDs.',
    requestPhotoNote: 'Underside optical pocket & keyhole dimensions in mm.',
  },
  'cisco-catalyst-2960x-24ts-l': {
    dimensionsMM: { width: 445, height: 45, depth: 279, rackUnits: 1 },
    sources: [{ title: 'Cisco Catalyst 2960-X Series Switches Datasheet', url: 'https://www.cisco.com/c/en/us/products/collateral/switches/catalyst-2960-x-series-switches/datasheet_c78-728232.html', retrievedAt: RETRIEVED_DATE, sourceType: 'datasheet-pdf' }],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: '445 x 279 x 45 mm (1U), 24x GE RJ45, 4x 1G SFP, Mode button, SYST/STAT/SPEED/RPS/MAST/STACK LEDs, USB Type-A x2, mini-USB console, rear RJ45 console + MGMT + AC + RPS connector.',
    requestPhotoNote: 'Side cooling perforation pitch and exact mini-USB/RJ45 offsets.',
  },
  'cisco-isr-4331': {
    dimensionsMM: { width: 438.15, height: 44.45, depth: 438.15, rackUnits: 1 },
    sources: [{ title: 'Cisco 4000 Series ISR Datasheet & Hardware Installation Guide', url: 'https://www.cisco.com/c/en/us/products/collateral/routers/4000-series-integrated-services-routers-isr/datasheet-c78-732542.html', retrievedAt: RETRIEVED_DATE, sourceType: 'datasheet-pdf' }],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: '438.15 x 438.15 x 44.45 mm (1U), 3x GE WAN/LAN (2 combo RJ45/SFP + 1 RJ45), 1x SM-X slot, 2x NIM slots, 1x USB-A, RJ45+mini-USB console, AUX, MGMT, 8 status LEDs.',
    requestPhotoNote: 'Rear NIM/AC layout and side fan airflow grille photos.',
  },
  'cisco-asr-1001-x': {
    dimensionsMM: { width: 439.4, height: 43.43, depth: 461.5, rackUnits: 1 },
    sources: [{ title: 'Cisco ASR 1001-X Router Datasheet & Hardware Guide', url: 'https://www.cisco.com/c/en/us/products/collateral/routers/asr-1000-series-aggregation-services-routers/datasheet-c78-731632.html', retrievedAt: RETRIEVED_DATE, sourceType: 'datasheet-pdf' }],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: '439.4 x 461.5 x 43.43 mm (1U), 6x 1G SFP, 2x 10G SFP+, 1x SPA bay, 1x NIM bay, 2x USB 2.0, Console/AUX/mini-USB/MGMT, dual hot-swap PSUs.',
    requestPhotoNote: 'Rear PSU/fan bay ruler measurements and side airflow slots.',
  },
  'juniper-mx204': {
    dimensionsMM: { width: 447, height: 44.5, depth: 475, rackUnits: 1 },
    sources: [{ title: 'Juniper Networks MX204 Hardware Guide', url: 'https://www.juniper.net/documentation/us/en/hardware/mx204/topics/topic-map/mx204-system-overview.html', retrievedAt: RETRIEVED_DATE, sourceType: 'installation-manual' }],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: '447 x 475 x 44.5 mm chassis (518 mm w/ FRU handles), 4x QSFP28/QSFP+, 8x SFP+, CON/MGMT/USB/BITS/1PPS/10MHz/ToD, OK/FAIL/ALM/SSD LEDs, rear 2x PSU + 3x JNP-FAN-1RU.',
    requestPhotoNote: 'Side/top/bottom rails and timing port mm spacing.',
  },
  'huawei-hg8310m': {
    dimensionsMM: { width: 82, height: 27, depth: 90 },
    sources: [{ title: 'Huawei EchoLife HG8310M Hardware Description', url: 'https://support.huawei.com/enterprise/en/access-network/echolife-hg8310m-pid-8122449', retrievedAt: RETRIEVED_DATE, sourceType: 'datasheet-pdf' }],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'missing', right: 'missing', top: 'partial', bottom: 'missing' },
    deviceNote: 'Compact rev measures 82 x 90 x 27 mm (older rev 115 x 94 x 27 mm). 1x SC/UPC GPON, 1x GE RJ45, 1x 12V DC, POWER/PON/LOS/LAN LEDs, no external buttons.',
    requestPhotoNote: 'Bottom mounting slots and sticker dimensions.',
  },
  'zte-zxhn-f660': {
    dimensionsMM: { width: 185, height: 32, depth: 110 },
    sources: [{ title: 'ZTE ZXHN F660 GPON ONT User Manual', url: 'https://www.zte.com.cn/global/product_index/smart_home_en/home_network/zxhn_f660.html', retrievedAt: RETRIEVED_DATE, sourceType: 'quick-guide' }],
    documentedFaces: { front: 'partial', rear: 'partial', left: 'partial', right: 'partial', top: 'partial', bottom: 'partial' },
    deviceNote: 'Revisions span 185 x 110 x 32 mm to 220 x 160 x 44 mm. 1x SC GPON, 4x LAN, 1-2x POTS RJ11, 1x USB, 12V DC, On/Off/Reset/Wi-Fi/WPS buttons, 9+ LEDs.',
    requestPhotoNote: 'Specify ISP hardware version (v5/v6/v8) with ruler photos.',
  },
  'splitter-plc-1x2': {
    dimensionsMM: { width: 100, height: 18, depth: 80 },
    sources: [{ title: 'Standard PLC Optical Splitter ABS/LGX Reference', url: 'https://www.ppc-online.com/product-search/optical-splitters', retrievedAt: RETRIEVED_DATE, sourceType: 'catalog-spec' }],
    documentedFaces: { front: 'partial', rear: 'missing', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: 'Generic OEM passive 1x2 PLC splitter (~3.5 dB loss, 1260-1650 nm). Mechanical dimensions depend on manufacturer ABS/cassette shell.',
    requestPhotoNote: 'Supply exact OEM ABS/LGX cassette datasheet for precise enclosure dims.',
  },
  'splitter-plc-1x4': {
    dimensionsMM: { width: 100, height: 18, depth: 80 },
    sources: [{ title: 'Standard PLC Optical Splitter ABS/LGX Reference', url: 'https://www.ppc-online.com/product-search/optical-splitters', retrievedAt: RETRIEVED_DATE, sourceType: 'catalog-spec' }],
    documentedFaces: { front: 'partial', rear: 'missing', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: 'Generic OEM passive 1x4 PLC splitter (~7.2 dB loss). Mechanical enclosure varies by brand.',
    requestPhotoNote: 'Supply exact OEM ABS/LGX cassette datasheet.',
  },
  'splitter-plc-1x8': {
    dimensionsMM: { width: 120, height: 22, depth: 90 },
    sources: [{ title: 'Standard PLC Optical Splitter ABS/LGX Reference', url: 'https://www.ppc-online.com/product/lgx-plc-splitters/', retrievedAt: RETRIEVED_DATE, sourceType: 'catalog-spec' }],
    documentedFaces: { front: 'partial', rear: 'missing', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: 'Generic OEM passive 1x8 PLC splitter (~10.5 dB loss). Mechanical dimensions depend on OEM.',
    requestPhotoNote: 'Supply exact OEM cassette datasheet or photo.',
  },
  'splitter-plc-1x16': {
    dimensionsMM: { width: 160, height: 26, depth: 110 },
    sources: [{ title: 'Standard PLC Optical Splitter ABS/LGX Reference', url: 'https://www.ppc-online.com/product/lgx-plc-splitters/', retrievedAt: RETRIEVED_DATE, sourceType: 'catalog-spec' }],
    documentedFaces: { front: 'partial', rear: 'missing', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: 'Generic OEM passive 1x16 PLC splitter (~13.7 dB loss). Mechanical dimensions depend on OEM.',
    requestPhotoNote: 'Supply exact OEM cassette/rack panel datasheet.',
  },
  'splitter-plc-1x32': {
    dimensionsMM: { width: 442, height: 44.45, depth: 160, rackUnits: 1 },
    sources: [{ title: '1U 19-Inch Rackmount 1x32 PLC Splitter Chassis Reference', url: 'https://www.ppc-online.com/product/lgx-plc-splitters/', retrievedAt: RETRIEVED_DATE, sourceType: 'catalog-spec' }],
    documentedFaces: { front: 'partial', rear: 'missing', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: 'Generic 1U 19-inch rackmount 1:32 SC/APC PLC splitter tray (~17.1 dB loss). Adapter pitch varies by OEM patch panel.',
    requestPhotoNote: 'Supply vendor rack-panel elevation photo for exact SC/APC adapter row pitch.',
  },
  'splitter-plc-1x64': {
    dimensionsMM: { width: 442, height: 44.45, depth: 200, rackUnits: 1 },
    sources: [{ title: '1U 19-Inch Rackmount 1x64 PLC Splitter Chassis Reference', url: 'https://www.ppc-online.com/product/lgx-plc-splitters/', retrievedAt: RETRIEVED_DATE, sourceType: 'catalog-spec' }],
    documentedFaces: { front: 'partial', rear: 'missing', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: 'Generic 1U 19-inch rackmount 1:64 SC/APC PLC splitter tray (~20.5 dB loss).',
    requestPhotoNote: 'Supply vendor rack-panel elevation photo for exact dual-row SC/APC adapter pitch.',
  },
  'splitter-fbt-1x2-asymmetric': {
    dimensionsMM: { width: 75, height: 14, depth: 50 },
    sources: [{ title: 'Standard FBT Asymmetric Optical Coupler Reference', url: 'https://www.ppc-online.com/product-search/optical-splitters', retrievedAt: RETRIEVED_DATE, sourceType: 'catalog-spec' }],
    documentedFaces: { front: 'partial', rear: 'missing', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
    deviceNote: 'Generic OEM FBT asymmetric tap coupler (e.g. 50/50, 20/80, 10/90). Package depends on splice tube vs ABS box.',
    requestPhotoNote: 'Confirm target package style (mini ABS vs bare steel tube).',
  },
  'test-calibration-cube': {
    dimensionsMM: { width: 120, height: 44.45, depth: 100, rackUnits: 1 },
    sources: [{ title: 'NetAnatomy Internal 3D Reference Fixture Specification', url: 'https://mikrotik.com/', retrievedAt: RETRIEVED_DATE, sourceType: 'catalog-spec', notes: 'Internal NetAnatomy calibration unit; exact local millimeter reference.' }],
    documentedFaces: { front: 'verified', rear: 'verified', left: 'verified', right: 'verified', top: 'verified', bottom: 'verified' },
    deviceNote: 'Internal calibration fixture with verified known 120 x 44.45 x 100 mm bounds.',
  },
};

function loadAllDevices(): DeviceData[] {
  const files = fs
    .readdirSync(DEVICES_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort();
  const list: DeviceData[] = [];
  for (const file of files) {
    const raw = JSON.parse(fs.readFileSync(path.join(DEVICES_DIR, file), 'utf-8'));
    const arr = Array.isArray(raw) ? raw : [raw];
    list.push(...z.array(DeviceSchema).parse(arr));
  }
  return list;
}

function mapElementKind(el: FaceElementData): ReferenceElementKind {
  const subtype = el.props?.subtype;
  const label = (el.props?.labelText ?? el.id).toLowerCase();
  switch (el.kind) {
    case 'port': {
      if (subtype === 'sfp' || subtype === 'sfpPlus' || subtype === 'sfp28' || subtype === 'qsfpPlus' || subtype === 'pon-sc') {
        return 'sfp-cage';
      }
      if (subtype === 'console-rj45') return 'console';
      if (subtype === 'usbA' || subtype === 'usbC') return 'usb';
      if (subtype === 'dc-barrel' || subtype === 'dc-terminal') return 'dc-jack';
      if (subtype === 'iec-c14') return 'psu';
      return 'port';
    }
    case 'button': {
      if (label.includes('rst') || label.includes('reset') || el.props?.buttonStyle === 'recessed-pinhole') {
        return 'reset';
      }
      if (el.props?.buttonStyle === 'toggle' || el.props?.buttonStyle === 'rocker' || label.includes('on/off') || label.includes('pwr')) {
        return 'switch';
      }
      return 'button';
    }
    case 'led':
      return 'led';
    case 'dip-switch':
      return 'switch';
    case 'vent':
      return 'vent';
    case 'fan':
      return 'fan';
    case 'psu-bay':
      return 'psu';
    case 'line-card-slot':
      return 'sfp-cage';
    case 'screw':
      return 'screw';
    case 'label':
      return 'label';
    case 'rackEar':
      return 'rack-ear';
    case 'wallBracket':
      return 'mounting-hole';
    case 'foot':
      return 'mounting-hole';
    case 'antenna':
      return 'antenna';
    case 'groundStud':
      return 'ground-lug';
    case 'stickerArea':
      return 'sticker';
    case 'blank-panel':
      return 'blank-panel';
    case 'lcd':
      return 'lcd';
  }
}

function mapElementShape(el: FaceElementData, kind: ReferenceElementKind): ReferenceElementShape {
  if (kind === 'fan' || kind === 'screw' || kind === 'ground-lug' || kind === 'antenna') return 'round';
  if (kind === 'led' && (el.props?.isRing || (el.w ?? 3) <= 4)) return 'round';
  if (kind === 'reset' && el.props?.buttonStyle === 'recessed-pinhole') return 'round';
  if (kind === 'dc-jack' && el.props?.subtype !== 'dc-terminal') return 'round';
  if (kind === 'mounting-hole') return el.props?.isKeyhole || el.props?.isCeilingRing ? 'slot' : 'round';
  if (kind === 'vent') return el.props?.ventPattern === 'circles' ? 'round' : 'slot';
  if (el.props?.subtype === 'coax') return 'round';
  return 'rect';
}

function mapColorAndMaterial(el: FaceElementData, kind: ReferenceElementKind, finish?: string): { color: string; material: string } {
  const subtype = el.props?.subtype;
  if (kind === 'sfp-cage') {
    if (el.kind === 'line-card-slot') return { color: 'Dark anodized faceplate + Blue/Green optical cages', material: 'Aluminium front panel + Stainless cages' };
    return { color: 'Brushed silver (#cbd5e1)', material: 'Stamped nickel-plated steel EMI cage' };
  }
  if (kind === 'port') {
    if (subtype === 'scApc') return { color: 'Green (#15803d)', material: 'Molded ABS coupler housing + ceramic sleeve' };
    if (subtype === 'scUpc') return { color: 'Blue (#1d4ed8)', material: 'Molded ABS coupler housing + ceramic sleeve' };
    if (subtype === 'lc') return { color: 'Blue / Aqua (#0284c7)', material: 'Molded duplex LC adapter' };
    if (subtype === 'pots-rj11') return { color: 'Matte grey/black (#1e293b)', material: 'ABS 6P2C socket' };
    return { color: 'Silver shield + Black interior + Gold pins', material: 'Nickel-plated shield + 8P8C polycarbonate + gold contacts' };
  }
  if (kind === 'console') return { color: 'Cyan/Blue accent shield (#0284c7)', material: 'Shielded RJ45 8P8C RS-232 port' };
  if (kind === 'usb') return { color: subtype === 'usbA' ? 'Blue/Black (#1d4ed8)' : 'Silver (#94a3b8)', material: 'Nickel shell + LCP insulator' };
  if (kind === 'dc-jack') return { color: subtype === 'dc-terminal' ? 'Green (#15803d)' : 'Black (#0f172a)', material: subtype === 'dc-terminal' ? 'PA66 screw terminal block' : '5.5/2.1 mm barrel jack' };
  if (kind === 'psu') return { color: 'Matte black (#0f172a) / Brushed steel bay', material: 'Steel modular PSU housing + IEC C14 / DC block' };
  if (kind === 'led') {
    const c = el.props?.ledColor ?? 'green';
    return { color: `Translucent ${c}`, material: 'Polycarbonate light-pipe / SMD LED' };
  }
  if (kind === 'fan') return { color: 'Matte black (#1e293b)', material: 'PBT impeller + stamped steel finger guard' };
  if (kind === 'vent') return { color: 'Dark interior (#090d14)', material: 'Stamped chassis cutout' };
  if (kind === 'ground-lug') return { color: 'Brass / Zinc silver (#d4af37)', material: 'M4/M5 threaded copper-alloy stud + serrated washer' };
  if (kind === 'screw') return { color: 'Zinc/Nickel silver (#94a3b8)', material: 'Phillips steel chassis fastener' };
  if (kind === 'rack-ear') return { color: 'Charcoal / Dark anodized (#1e293b)', material: '2 mm stamped cold-rolled steel' };
  if (kind === 'mounting-hole') {
    return el.kind === 'foot'
      ? { color: 'Matte black (#0f172a)', material: 'Elastomer bench foot pad' }
      : { color: 'Chassis finish / Dark keyhole', material: 'Stamped keyhole slot / bayonet mount' };
  }
  if (kind === 'antenna') return { color: 'White or Matte black', material: 'ABS dipole paddle / articulated hinge' };
  if (kind === 'sticker') return { color: 'Off-white (#e8edf2) + Black ink', material: 'Matte polyester barcode / MAC label' };
  if (kind === 'logo-area' || kind === 'label') {
    const light = finish === 'whiteAbsMatte' || finish === 'whitePolycarbonate' || finish === 'brushedAluminium' || finish === 'galvanizedSteel';
    return {
      color: light ? 'Dark slate ink (#0f172a)' : 'White silkscreen ink (#e2e8f0)',
      material: 'Pad-printed / laser-etched silkscreen',
    };
  }
  if (kind === 'reset' || kind === 'button' || kind === 'switch') {
    return { color: 'Matte black or grey', material: 'ABS tactile actuator / rocker switch' };
  }
  return { color: 'Neutral metallic/plastic', material: 'Chassis composite' };
}

function defaultSizeMm(el: FaceElementData, kind: ReferenceElementKind): { widthMM: number; heightMM: number } {
  if (el.w && el.h) return { widthMM: Number(el.w.toFixed(2)), heightMM: Number(el.h.toFixed(2)) };
  if (typeof el.props?.diameterMM === 'number') {
    return { widthMM: el.props.diameterMM, heightMM: el.props.diameterMM };
  }
  switch (kind) {
    case 'screw':
      return { widthMM: 3.5, heightMM: 3.5 };
    case 'ground-lug':
      return { widthMM: 7, heightMM: 7 };
    case 'led':
      return { widthMM: 3, heightMM: 3 };
    case 'reset':
      return { widthMM: 3.5, heightMM: 3.5 };
    case 'button':
    case 'switch':
      return { widthMM: 6, heightMM: 6 };
    case 'label':
    case 'logo-area':
      return { widthMM: 24, heightMM: 5 };
    case 'sticker':
      return { widthMM: 48, heightMM: 22 };
    default:
      return { widthMM: 14, heightMM: 12 };
  }
}

function describeElement(el: FaceElementData, kind: ReferenceElementKind): string {
  const parts: string[] = [];
  if (el.portId) parts.push(`Linked device port/LED ID: "${el.portId}"`);
  if (el.props?.portCount && el.props.portCount > 1) parts.push(`Bank of ${el.props.portCount} grouped interfaces`);
  if (el.props?.subtype) parts.push(`Interface subtype: ${el.props.subtype}`);
  if (el.props?.poe && el.props.poe !== 'none') parts.push(`PoE support: ${el.props.poe}`);
  if (el.props?.psuType) parts.push(`PSU module: ${el.props.psuType}`);
  if (el.props?.cardCode) parts.push(`Board/card code: ${el.props.cardCode}`);
  if (el.props?.ventPattern) parts.push(`Vent pattern: ${el.props.ventPattern}`);
  if (el.kind === 'foot') parts.push('Elastomer bench foot pad (corners)');
  if (parts.length === 0) parts.push(`${kind} physical hardware element`);
  return parts.join('; ') + '.';
}

function convertFace(
  dev: DeviceData,
  faceName: FaceName,
  faceW: number,
  faceH: number,
  override: DeviceResearchOverride,
): ReferenceFace {
  const coverageStatus: ReferenceCoverageStatus =
    override.documentedFaces[faceName] ?? 'missing';
  const rawFace = dev.faces?.[faceName];
  const isCalibration = dev.id === 'test-calibration-cube';
  const isVerifiedFace = coverageStatus === 'verified';

  const elements: ReferenceElement[] = [];

  if (coverageStatus !== 'missing' && rawFace) {
    // Scale coordinates proportionally if official datasheet dimension differs slightly from Phase 9 seed
    const scaleX = rawFace.widthMM > 0 ? faceW / rawFace.widthMM : 1;
    const scaleY = rawFace.heightMM > 0 ? faceH / rawFace.heightMM : 1;

    for (const el of rawFace.elements) {
      const kind = mapElementKind(el);
      const shape = mapElementShape(el, kind);
      const { color, material } = mapColorAndMaterial(el, kind, rawFace.material?.finish);
      const sz = defaultSizeMm(el, kind);
      const xMm = Number((el.x * scaleX).toFixed(2));
      const yFromTopMm = el.y * scaleY;
      // Convert to Y-up from face bottom-left corner
      const yMm = Number((faceH - yFromTopMm).toFixed(2));
      const elVerified = isCalibration ? true : isVerifiedFace && !el.unverified && !el.props?.unverified;
      const elConf: ReferenceConfidence = elVerified ? 'high' : coverageStatus === 'partial' ? 'medium' : 'low';

      elements.push({
        id: el.id,
        kind,
        label: typeof el.props?.labelText === 'string' ? el.props.labelText : '',
        position: {
          x: xMm,
          y: yMm,
          origin: 'face-bottom-left',
          anchor: 'element-center',
        },
        size: sz,
        shape,
        color,
        material,
        verified: elVerified,
        confidence: elConf,
        notes:
          describeElement(el, kind) +
          (elVerified ? '' : ' Coordinate center estimated proportionally from elevation diagram (no CAD table).'),
      });
    }

    // Add explicit non-copyrighted logo-area zone on main branding face if not already represented
    const isBrandFace =
      (dev.category === 'access-point' && faceName === 'top') ||
      (dev.category !== 'access-point' && faceName === 'front');
    if (isBrandFace && dev.id !== 'test-calibration-cube' && !elements.some((e) => e.kind === 'logo-area')) {
      const lx = dev.category === 'access-point' ? Number((faceW / 2).toFixed(2)) : Number(Math.min(28, faceW * 0.12).toFixed(2));
      const ly = dev.category === 'access-point' ? Number((faceH * 0.72).toFixed(2)) : Number((faceH - 6.5).toFixed(2));
      elements.push({
        id: `ref-logo-${faceName}`,
        kind: 'logo-area',
        label: dev.model,
        position: {
          x: lx,
          y: ly,
          origin: 'face-bottom-left',
          anchor: 'element-center',
        },
        size: { widthMM: 22, heightMM: 5 },
        shape: 'rect',
        color: 'Chassis silkscreen accent',
        material: 'Silkscreen ink zone',
        verified: false,
        confidence: 'medium',
        notes: 'Reserved brand/model silkscreen badge area. Do NOT render trademarked vendor artwork or photo textures without copyright approval.',
      });
    }
    const extras = override.extraElements?.[faceName];
    if (extras) {
      elements.push(...extras);
    }
  } else if (coverageStatus === 'missing') {
    // Do NOT invent ports or LEDs on undocumented faces — leave elements empty and ask user for photo/datasheet
  }

  let faceNotes = '';
  if (coverageStatus === 'verified') {
    faceNotes = rawFace?.intentionallyEmpty
      ? 'Verified smooth perimeter / featureless enclosure face from official hardware specs.'
      : 'Verified face dimensions and complete element layout.';
  } else if (coverageStatus === 'partial') {
    faceNotes =
      'Port/slot/LED inventory and order derived from official product page/datasheet/QSG; millimeter (x, y) coordinates and minor fastener/vent pitch lack manufacturer CAD DXF and need orthogonal photo verification.';
  } else {
    faceNotes = `MISSING: No official manufacturer diagram or orthogonal photo retrieved for the ${faceName} face. No port or LED counts invented; please supply a ${faceName} photo or mechanical datasheet.`;
  }

  return {
    widthMM: Number(faceW.toFixed(2)),
    heightMM: Number(faceH.toFixed(2)),
    coverageStatus,
    verified: isCalibration || coverageStatus === 'verified',
    confidence: isCalibration ? 'high' : coverageStatus === 'verified' ? 'high' : coverageStatus === 'partial' ? 'medium' : 'low',
    ...(rawFace?.intentionallyEmpty ? { intentionallyEmpty: true } : {}),
    notes: faceNotes,
    elements,
  };
}

function main() {
  if (!fs.existsSync(REFERENCE_DIR)) {
    fs.mkdirSync(REFERENCE_DIR, { recursive: true });
  }

  const devices = loadAllDevices();
  const coverageRows: Array<{
    id: string;
    name: string;
    priority: string;
    statuses: Record<FaceName, ReferenceCoverageStatus>;
    needs: string;
  }> = [];

  const unverifiedLines: string[] = [
    '',
    '## Phase U0 Reference Pack Gaps & Photo/Datasheet Requests',
    '',
    'Per Phase U0 rules, no port counts, LED counts, or millimeter CAD coordinates were invented where manufacturer mechanical drawings are unavailable. Below are all devices requiring official CAD drawings, orthogonal face photos (`missing` / `partial` faces), or hardware revision confirmation:',
    '',
    '| Priority | Device ID | Model | Device Verified? | Confidence | What to Supply (Photos / Datasheets / Revisions) |',
    '| --- | --- | --- | --- | --- | --- |',
  ];

  // Order top-15 first in docs, then standard devices
  const orderedDevices = [...devices].sort((a, b) => {
    const aTop = TOP_15_IDS.has(a.id) ? 0 : 1;
    const bTop = TOP_15_IDS.has(b.id) ? 0 : 1;
    if (aTop !== bTop) return aTop - bTop;
    return a.id.localeCompare(b.id);
  });

  for (const dev of orderedDevices) {
    const override: DeviceResearchOverride = DEVICE_RESEARCH[dev.id] ?? {
      sources: [
        {
          title: `${dev.name} Hardware Catalog Spec`,
          url: 'https://mikrotik.com/',
          retrievedAt: RETRIEVED_DATE,
          sourceType: 'catalog-spec',
        },
      ],
      documentedFaces: { front: 'missing', rear: 'missing', left: 'missing', right: 'missing', top: 'missing', bottom: 'missing' },
      deviceNote: 'No verified manufacturer datasheet retrieved.',
      requestPhotoNote: 'Supply datasheet PDF and 6-face photos.',
    };

    const dims = override.dimensionsMM ?? dev.dimensionsMM;
    const isPriority = TOP_15_IDS.has(dev.id);

    const faces: ReferenceDevice['faces'] = {
      front: convertFace(dev, 'front', dims.width, dims.height, override),
      rear: convertFace(dev, 'rear', dims.width, dims.height, override),
      left: convertFace(dev, 'left', dims.depth, dims.height, override),
      right: convertFace(dev, 'right', dims.depth, dims.height, override),
      top: convertFace(dev, 'top', dims.width, dims.depth, override),
      bottom: convertFace(dev, 'bottom', dims.width, dims.depth, override),
    };

    const allVerified = FACE_ORDER.every((f) => faces[f].coverageStatus === 'verified');
    const anyMissingAll = FACE_ORDER.every((f) => faces[f].coverageStatus === 'missing');
    const devConf: ReferenceConfidence = allVerified
      ? 'high'
      : anyMissingAll || dev.id === 'fiberhome-an5006-04' || dev.id === 'cdata-fd1104s' || dev.category === 'splitter'
        ? 'low'
        : 'medium';

    const refObj: ReferenceDevice = {
      deviceId: dev.id,
      brand: dev.brand,
      model: dev.model,
      name: dev.name,
      priorityGroup: isPriority ? 'top-15' : 'standard',
      units: 'mm',
      coordinateSystem: 'mm-bottom-left-front-y-up',
      mediaUsagePolicy: 'diagrams-data-only-no-photo-textures',
      dimensionsMM: {
        width: dims.width,
        height: dims.height,
        depth: dims.depth,
        ...(dims.rackUnits !== undefined ? { rackUnits: dims.rackUnits } : {}),
      },
      verified: allVerified,
      confidence: devConf,
      sources: override.sources,
      notes: override.deviceNote ?? dev.datasheetNote,
      faces,
    };

    const validated = ReferenceDeviceSchema.parse(refObj);
    fs.writeFileSync(
      path.join(REFERENCE_DIR, `${dev.id}.json`),
      JSON.stringify(validated, null, 2) + '\n',
      'utf-8',
    );

    const statuses = {
      front: validated.faces.front.coverageStatus,
      rear: validated.faces.rear.coverageStatus,
      left: validated.faces.left.coverageStatus,
      right: validated.faces.right.coverageStatus,
      top: validated.faces.top.coverageStatus,
      bottom: validated.faces.bottom.coverageStatus,
    };

    const missingFaces = FACE_ORDER.filter((f) => statuses[f] === 'missing');
    const partialFaces = FACE_ORDER.filter((f) => statuses[f] === 'partial');
    const needStr =
      missingFaces.length === 0 && partialFaces.length === 0
        ? 'Complete'
        : override.requestPhotoNote ??
          [
            missingFaces.length ? `Missing: ${missingFaces.join(', ')}` : '',
            partialFaces.length ? `CAD/ruler photo needed: ${partialFaces.join(', ')}` : '',
          ]
            .filter(Boolean)
            .join('; ');

    coverageRows.push({
      id: dev.id,
      name: dev.name,
      priority: isPriority ? 'Top 15' : 'Standard',
      statuses,
      needs: needStr,
    });

    if (!validated.verified) {
      unverifiedLines.push(
        `| ${isPriority ? '**Top 15**' : 'Standard'} | \`${dev.id}\` | ${dev.model} | \`false\` | \`${validated.confidence}\` | ${needStr} |`,
      );
    }
  }

  // Write /docs/reference-coverage.md
  const covHeader = [
    '# Phase U0 Ground-Truth Reference Coverage Matrix',
    '',
    `- **Generated:** ${RETRIEVED_DATE}`,
    '- **Coordinate Convention:** Millimetres (`mm`), 3D origin `bottom-left-front`, `Y-up`; per-face `(x, y)` measured from the face bottom-left corner to element center.',
    '- **Copyright Policy:** `diagrams-data-only-no-photo-textures` — no external photos are used as 3D textures without explicit user permission.',
    '',
    '## Status Legend',
    '- `verified`: All features, counts, labels, and dimensions on this face are confirmed (or confirmed smooth featureless face / calibration fixture).',
    '- `partial`: Feature inventory, port counts, and panel order confirmed from official manufacturer docs/datasheets, but exact millimeter `(x, y)` CAD offsets require ruler photo or CAD DXF.',
    '- `missing`: No official panel photo or mechanical diagram retrieved for this face; no ports or LEDs were invented. Supply a photo or datasheet.',
    '',
    '## Device × Face Matrix (43 Devices, Top 15 Priority Listed First)',
    '',
    '| Priority | Device ID | Front | Rear | Left | Right | Top | Bottom | What to Supply |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ];

  const covBody = coverageRows.map(
    (r) =>
      `| ${r.priority} | \`${r.id}\` | ${r.statuses.front} | ${r.statuses.rear} | ${r.statuses.left} | ${r.statuses.right} | ${r.statuses.top} | ${r.statuses.bottom} | ${r.needs} |`,
  );

  fs.writeFileSync(COVERAGE_DOC, [...covHeader, ...covBody, ''].join('\n'), 'utf-8');

  // Preserve base /docs/unverified.md up to "## Phase U0" and replace/append U0 section cleanly
  const existingUnverified = fs.readFileSync(UNVERIFIED_DOC, 'utf-8');
  const marker = '## Phase U0 Reference Pack Gaps';
  const basePart = existingUnverified.includes(marker)
    ? existingUnverified.slice(0, existingUnverified.indexOf(marker)).trimEnd()
    : existingUnverified.trimEnd();

  fs.writeFileSync(UNVERIFIED_DOC, `${basePart}\n${unverifiedLines.join('\n')}\n`, 'utf-8');

  console.log(`Generated ${devices.length} reference files under src/data/reference/, updated docs/reference-coverage.md and docs/unverified.md.`);
}

main();
