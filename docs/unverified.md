# Unverified Hardware Specifications

Per project rules, any hardware specification (exact chassis depth/weight, maximum power draw, port coordinates, or firmware-specific optic limits) not directly measured from an official manufacturer CAD/datasheet during authoring is marked `"unverified": true` in `/src/data/*.json` and listed here for manual review.

## Devices Marked `unverified: true`

| Device ID | Model | Fields to Verify |
| --- | --- | --- |
| `mikrotik-ccr2004-1g-12s-2xs` | CCR2004-1G-12S+2XS | Exact weight (`2.4 kg`), max power (`49 W`), faceplate port coordinates |
| `mikrotik-ccr2116-12g-4s+` | CCR2116-12G-4S+ | Exact depth (`199 mm`), weight (`2.3 kg`), max power (`60 W`), port coordinates |
| `mikrotik-crs326-24g-2s+` | CRS326-24G-2S+RM | Exact depth (`144 mm`), weight (`1.3 kg`), power (`24 W`), port coordinates |
| `mikrotik-hex-rb750gr3` | RB750Gr3 (hEX) | Exact weight (`0.13 kg`), power (`5 W`), port coordinates |
| `mikrotik-hap-ax2` | C52iG-5HaxD2HaxD-TC | Exact chassis dimensions/weight (`0.35 kg`), max power (`12 W`) |
| `mikrotik-rb5009` | RB5009UG+S+IN | Exact dimensions (`220×22×125 mm`), weight (`0.65 kg`), power (`14 W`) |
| `cisco-catalyst-2960x-24ts-l` | WS-C2960X-24TS-L | Exact weight (`3.7 kg`), typical power (`35 W`), port coordinates |
| `cisco-isr-4331` | ISR4331/K9 | Exact depth/weight (`8.4 kg`), typical power (`100 W`), port coordinates |
| `cisco-asr-1001-x` | ASR1001-X | Exact depth/weight (`11.3 kg`), typical power (`250 W`), port coordinates |
| `juniper-mx204` | MX204 | Exact depth/weight (`10.5 kg`), typical power (`270 W`), port coordinates |
| `huawei-ma5608t` | SmartAX MA5608T | Exact weight (`9.8 kg`), typical power (`180 W`), board slot coordinates |
| `huawei-s5720-28p-li-ac` | S5720-28P-LI-AC | Exact height (`43.6 mm`), weight (`3.1 kg`), power (`25 W`) |
| `huawei-echolife-hg8145v5` | EchoLife HG8145V5 | Exact dimensions/weight (`0.25 kg`), power (`12 W`) |
| `huawei-hg8310m` | EchoLife HG8310M | Exact dimensions/weight (`0.14 kg`), power (`3.5 W`) |
| `zte-zxa10-c320` | ZXA10 C320 | Exact depth/weight (`9.2 kg`), power (`160 W`), slot coordinates |
| `zte-zxhn-f670l` | ZXHN F670L | Exact dimensions/weight (`0.28 kg`), power (`13 W`) |
| `zte-zxhn-f660` | ZXHN F660 | Exact dimensions/weight (`0.24 kg`), power (`10 W`) |
| `vsol-v1600d4` | V1600D4 | Exact depth/weight (`2.6 kg`), power (`35 W`), port coordinates |
| `vsol-v1600g1-b` | V1600G1-B | Exact depth/weight (`4.2 kg`), power (`65 W`), port coordinates |
| `vsol-v2801q` | V2801Q | Exact dimensions/weight (`0.1 kg`), power (`3 W`) |
| `bdcom-p3310c` | P3310C | Exact depth/weight (`4.2 kg`), power (`45 W`), port coordinates |
| `bdcom-gp3600-08` | GP3600-08 | Exact depth/weight (`4.4 kg`), power (`70 W`), port coordinates |
| `bdcom-gp1702-1g` | GP1702-1G | Exact dimensions/weight (`0.12 kg`), power (`3.5 W`) |
| `cdata-fd1104s` | FD1104S | Exact depth/weight (`2.8 kg`), power (`35 W`), port coordinates |
| `cdata-fd1608s-b0` | FD1608S-B0 | Exact depth/weight (`4.1 kg`), power (`55 W`), port coordinates |
| `cdata-fd511g-x` | FD511G-X | Exact dimensions/weight (`0.11 kg`), power (`3.5 W`) |
| `fiberhome-an5006-04` | AN5006-04 | Exact depth/weight (`3.4 kg`), power (`40 W`), port coordinates |
| `fiberhome-an5516-04` | AN5516-04 | Exact depth/weight (`8.5 kg`), power (`150 W`), slot coordinates |
| `fiberhome-hg6143d` | HG6143D | Exact dimensions/weight (`0.26 kg`), power (`12 W`) |
| `tp-link-omada-eap610` | EAP610 | Exact dimensions/weight (`0.42 kg`), max power (`12.8 W`) |
| `tp-link-tl-sg108` | TL-SG108 | Exact dimensions/weight (`0.35 kg`), max power (`3.7 W`) |
| `ubiquiti-unifi-u6-pro` | U6-Pro | Exact dimensions/weight (`0.46 kg`), max power (`13 W`) |
| `ubiquiti-uisp-router-pro` | UISP-R-Pro | Exact depth/weight (`2.9 kg`), max power (`30 W`) |
| `mc-1000-sc-sm-bidi-a` | MC220L-BiDi-A | Exact dimensions/weight (`0.18 kg`), power (`3.5 W`) |
| `mc-1000-sc-sm-bidi-b` | MC220L-BiDi-B | Exact dimensions/weight (`0.18 kg`), power (`3.5 W`) |

## Modules Marked `unverified: true`

| Module ID | Name | Fields to Verify |
| --- | --- | --- |
| `sfp28-25g-lr` | 25GBASE-LR Single-Mode SFP28 | Exact vendor-specific Tx/Rx dBm limits |
| `xgs-pon-olt-sfp-plus-n1` | XGS-PON OLT SFP+ N1/N2 | Exact Class N1/N2 overload dBm threshold |
| `gpon-onu-sfp-stick` | GPON ONU SFP Stick | Exact vendor-specific Tx/Rx dBm and thermal range |

## Phase 9 Face-by-Face 3D Layout Notes

- **Official Dimensions Corrected:** `huawei-ma5608t` updated from `3U / 130.5 mm` to verified `2U / 88.9 × 442 × 244.5 mm` subrack dimensions per Huawei SmartAX MA5608T hardware documentation.
- **Estimated Millimeter Coordinates (`unverified: true`):** Individual `x`/`y` coordinates (measured in mm from each face's top-left corner), inter-group SFP cage pitches, rear fan spacings, and keyhole wall-mount distances across all 43 devices' `faces` arrays are derived from vendor front/rear elevations and QSG drawings rather than manufacturer STEP CAD files.
- **Research References:** Per-device source URLs and verified face inventories are archived under `/docs/research/<device-id>.md`.

## Phase U0 Reference Pack Gaps & Photo/Datasheet Requests

Per Phase U0 rules, no port counts, LED counts, or millimeter CAD coordinates were invented where manufacturer mechanical drawings are unavailable. Below are all devices requiring official CAD drawings, orthogonal face photos (`missing` / `partial` faces), or hardware revision confirmation:

| Priority | Device ID | Model | Device Verified? | Confidence | What to Supply (Photos / Datasheets / Revisions) |
| --- | --- | --- | --- | --- | --- |
| **Top 15** | `bdcom-p3310c` | P3310C | `false` | `medium` | Front & rear close-ups showing exact combo port numbering and PSU module bay. |
| **Top 15** | `huawei-echolife-hg8145v5` | EchoLife HG8145V5 | `false` | `medium` | Exact millimeter port/button centers for the 173x120x30 mm hardware batch. |
| **Top 15** | `huawei-ma5608t` | SmartAX MA5608T | `false` | `medium` | Exact millimeter slot divider bounds and top/bottom rail guide/label layout. |
| **Top 15** | `huawei-s5720-28p-li-ac` | S5720-28P-LI-AC | `false` | `medium` | Rear AC/GND/label photo and side ventilation pattern in mm. |
| **Top 15** | `mikrotik-ccr2004-1g-12s-2xs` | CCR2004-1G-12S+2XS | `false` | `medium` | Side/top/bottom chassis vent/screw layout and front faceplate millimeter CAD pitch. |
| **Top 15** | `mikrotik-ccr2116-12g-4s+` | CCR2116-12G-4S+ | `false` | `medium` | Side/top/bottom photos and exact front port-group mm pitch. |
| **Top 15** | `mikrotik-crs326-24g-2s+` | CRS326-24G-2S+RM | `false` | `medium` | Side/top/bottom enclosure photos and exact mm port offsets. |
| **Top 15** | `mikrotik-hap-ax2` | C52iG-5HaxD2HaxD-TC (hAP ax2) | `false` | `medium` | Confirm stand-mounted vs flat orientation, side vent grids, and underside wall-mount keyhole spacing. |
| **Top 15** | `mikrotik-hex-rb750gr3` | RB750Gr3 (hEX) | `false` | `medium` | Bottom keyhole mounting distance and side microSD/USB opening mm coordinates. |
| **Top 15** | `mikrotik-rb5009` | RB5009UG+S+IN | `false` | `medium` | Left/bottom screw & wall-mount template dimensions in mm. |
| **Top 15** | `tp-link-omada-eap610` | EAP610 | `false` | `medium` | Bottom mounting bay ruler photo to verify port/reset positions on v2/v3 slim rev. |
| **Top 15** | `ubiquiti-unifi-u6-pro` | U6-Pro | `false` | `medium` | Orthogonal bottom-well ruler photo to confirm RJ45 & reset mm offsets. |
| **Top 15** | `vsol-v1600d4` | V1600D4 | `false` | `medium` | Rear PSU/fan/GND close-up and side/top/bottom photos. |
| **Top 15** | `zte-zxa10-c320` | ZXA10 C320 | `false` | `medium` | Rear backplane/earthing photo and millimeter slot pitch table. |
| **Top 15** | `zte-zxhn-f670l` | ZXHN F670L | `false` | `medium` | Specify ISP carrier hardware revision and supply top/bottom/rear ruler photos. |
| Standard | `bdcom-gp1702-1g` | GP1702-1G | `false` | `medium` | Confirm hardware batch dimensions and bottom mounting slots. |
| Standard | `bdcom-gp3600-08` | GP3600-08 | `false` | `medium` | Front & rear elevation diagram with port pitch in mm. |
| Standard | `cdata-fd1104s` | FD1104S | `false` | `low` | Exact model variant (FD1104S vs FD1104S-B0) front & rear photos needed. |
| Standard | `cdata-fd1608s-b0` | FD1608S-B0 | `false` | `medium` | Rear PSU/fan bay photo and side dimensions. |
| Standard | `cdata-fd511g-x` | FD511G-X | `false` | `medium` | Confirm OEM plastic casing mold (R670 vs F331/F360) with top/bottom photo. |
| Standard | `cisco-asr-1001-x` | ASR1001-X | `false` | `medium` | Rear PSU/fan bay ruler measurements and side airflow slots. |
| Standard | `cisco-catalyst-2960x-24ts-l` | WS-C2960X-24TS-L | `false` | `medium` | Side cooling perforation pitch and exact mini-USB/RJ45 offsets. |
| Standard | `cisco-isr-4331` | ISR4331/K9 | `false` | `medium` | Rear NIM/AC layout and side fan airflow grille photos. |
| Standard | `fiberhome-an5006-04` | AN5006-04 | `false` | `low` | Please confirm whether to model the AN5006-04 desktop MDU (~250x180x80 mm) or supply a photo/datasheet of the target 1U unit. |
| Standard | `fiberhome-an5516-04` | AN5516-04 | `false` | `medium` | Front card-cage elevation & rear backplane photo. |
| Standard | `fiberhome-hg6143d` | HG6143D | `false` | `medium` | Underside optical pocket & keyhole dimensions in mm. |
| Standard | `huawei-hg8310m` | EchoLife HG8310M | `false` | `medium` | Bottom mounting slots and sticker dimensions. |
| Standard | `juniper-mx204` | MX204 | `false` | `medium` | Side/top/bottom rails and timing port mm spacing. |
| Standard | `mc-1000-sc-sm-bidi-a` | MC220L-BiDi-A (1310/1550) | `false` | `medium` | Specific brand OEM faceplate photo (fixed SC BiDi vs SFP cage MC220L). |
| Standard | `mc-1000-sc-sm-bidi-b` | MC220L-BiDi-B (1550/1310) | `false` | `medium` | Specific brand OEM faceplate photo (fixed SC BiDi vs SFP cage MC220L). |
| Standard | `splitter-fbt-1x2-asymmetric` | FBT-1x2-Ratios | `false` | `low` | Confirm target package style (mini ABS vs bare steel tube). |
| Standard | `splitter-plc-1x16` | PLC-1x16-SC-APC | `false` | `low` | Supply exact OEM cassette/rack panel datasheet. |
| Standard | `splitter-plc-1x2` | PLC-1x2-SC-APC | `false` | `low` | Supply exact OEM ABS/LGX cassette datasheet for precise enclosure dims. |
| Standard | `splitter-plc-1x32` | PLC-1x32-SC-APC | `false` | `low` | Supply vendor rack-panel elevation photo for exact SC/APC adapter row pitch. |
| Standard | `splitter-plc-1x4` | PLC-1x4-SC-APC | `false` | `low` | Supply exact OEM ABS/LGX cassette datasheet. |
| Standard | `splitter-plc-1x64` | PLC-1x64-SC-APC | `false` | `low` | Supply vendor rack-panel elevation photo for exact dual-row SC/APC adapter pitch. |
| Standard | `splitter-plc-1x8` | PLC-1x8-SC-APC | `false` | `low` | Supply exact OEM cassette datasheet or photo. |
| Standard | `tp-link-tl-sg108` | TL-SG108 | `false` | `medium` | Underside wall-mount slot center spacing and rear DC/Kensington slot photo. |
| Standard | `ubiquiti-uisp-router-pro` | UISP-R-Pro | `false` | `medium` | Side/top/bottom photos and LCM display bezel mm dimensions. |
| Standard | `vsol-v1600g1-b` | V1600G1-B | `false` | `medium` | Rear PSU/fan bay photo and side airflow cutout measurements. |
| Standard | `vsol-v2801q` | V2801Q | `false` | `medium` | Bottom sticker/keyhole and side vent photo. |
| Standard | `zte-zxhn-f660` | ZXHN F660 | `false` | `medium` | Specify ISP hardware version (v5/v6/v8) with ruler photos. |
