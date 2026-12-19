# Phase U0 Ground-Truth Reference Coverage Matrix

- **Generated:** 2026-12-15
- **Coordinate Convention:** Millimetres (`mm`), 3D origin `bottom-left-front`, `Y-up`; per-face `(x, y)` measured from the face bottom-left corner to element center.
- **Copyright Policy:** `diagrams-data-only-no-photo-textures` — no external photos are used as 3D textures without explicit user permission.

## Status Legend
- `verified`: All features, counts, labels, and dimensions on this face are confirmed (or confirmed smooth featureless face / calibration fixture).
- `partial`: Feature inventory, port counts, and panel order confirmed from official manufacturer docs/datasheets, but exact millimeter `(x, y)` CAD offsets require ruler photo or CAD DXF.
- `missing`: No official panel photo or mechanical diagram retrieved for this face; no ports or LEDs were invented. Supply a photo or datasheet.

## Device × Face Matrix (43 Devices, Top 15 Priority Listed First)

| Priority | Device ID | Front | Rear | Left | Right | Top | Bottom | What to Supply |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Top 15 | `bdcom-p3310c` | partial | partial | missing | missing | missing | missing | Front & rear close-ups showing exact combo port numbering and PSU module bay. |
| Top 15 | `huawei-echolife-hg8145v5` | partial | partial | partial | partial | partial | partial | Exact millimeter port/button centers for the 173x120x30 mm hardware batch. |
| Top 15 | `huawei-ma5608t` | partial | partial | partial | partial | missing | missing | Exact millimeter slot divider bounds and top/bottom rail guide/label layout. |
| Top 15 | `huawei-s5720-28p-li-ac` | partial | partial | missing | missing | missing | missing | Rear AC/GND/label photo and side ventilation pattern in mm. |
| Top 15 | `mikrotik-ccr2004-1g-12s-2xs` | partial | partial | missing | missing | missing | missing | Side/top/bottom chassis vent/screw layout and front faceplate millimeter CAD pitch. |
| Top 15 | `mikrotik-ccr2116-12g-4s+` | partial | partial | missing | missing | missing | missing | Side/top/bottom photos and exact front port-group mm pitch. |
| Top 15 | `mikrotik-crs326-24g-2s+` | partial | partial | missing | missing | missing | missing | Side/top/bottom enclosure photos and exact mm port offsets. |
| Top 15 | `mikrotik-hap-ax2` | partial | partial | missing | missing | partial | missing | Confirm stand-mounted vs flat orientation, side vent grids, and underside wall-mount keyhole spacing. |
| Top 15 | `mikrotik-hex-rb750gr3` | partial | partial | partial | partial | partial | missing | Bottom keyhole mounting distance and side microSD/USB opening mm coordinates. |
| Top 15 | `mikrotik-rb5009` | partial | partial | missing | partial | partial | missing | Left/bottom screw & wall-mount template dimensions in mm. |
| Top 15 | `tp-link-omada-eap610` | verified | verified | verified | verified | partial | partial | Bottom mounting bay ruler photo to verify port/reset positions on v2/v3 slim rev. |
| Top 15 | `ubiquiti-unifi-u6-pro` | verified | verified | verified | verified | partial | partial | Orthogonal bottom-well ruler photo to confirm RJ45 & reset mm offsets. |
| Top 15 | `vsol-v1600d4` | partial | partial | missing | missing | missing | missing | Rear PSU/fan/GND close-up and side/top/bottom photos. |
| Top 15 | `zte-zxa10-c320` | partial | partial | missing | missing | missing | missing | Rear backplane/earthing photo and millimeter slot pitch table. |
| Top 15 | `zte-zxhn-f670l` | partial | partial | partial | partial | partial | partial | Specify ISP carrier hardware revision and supply top/bottom/rear ruler photos. |
| Standard | `bdcom-gp1702-1g` | partial | partial | missing | missing | partial | missing | Confirm hardware batch dimensions and bottom mounting slots. |
| Standard | `bdcom-gp3600-08` | partial | partial | missing | missing | missing | missing | Front & rear elevation diagram with port pitch in mm. |
| Standard | `cdata-fd1104s` | partial | missing | missing | missing | missing | missing | Exact model variant (FD1104S vs FD1104S-B0) front & rear photos needed. |
| Standard | `cdata-fd1608s-b0` | partial | partial | missing | missing | missing | missing | Rear PSU/fan bay photo and side dimensions. |
| Standard | `cdata-fd511g-x` | partial | partial | missing | missing | partial | missing | Confirm OEM plastic casing mold (R670 vs F331/F360) with top/bottom photo. |
| Standard | `cisco-asr-1001-x` | partial | partial | missing | missing | missing | missing | Rear PSU/fan bay ruler measurements and side airflow slots. |
| Standard | `cisco-catalyst-2960x-24ts-l` | partial | partial | missing | missing | missing | missing | Side cooling perforation pitch and exact mini-USB/RJ45 offsets. |
| Standard | `cisco-isr-4331` | partial | partial | missing | missing | missing | missing | Rear NIM/AC layout and side fan airflow grille photos. |
| Standard | `fiberhome-an5006-04` | missing | missing | missing | missing | missing | missing | Please confirm whether to model the AN5006-04 desktop MDU (~250x180x80 mm) or supply a photo/datasheet of the target 1U unit. |
| Standard | `fiberhome-an5516-04` | partial | partial | missing | missing | missing | missing | Front card-cage elevation & rear backplane photo. |
| Standard | `fiberhome-hg6143d` | partial | partial | partial | partial | partial | partial | Underside optical pocket & keyhole dimensions in mm. |
| Standard | `huawei-hg8310m` | partial | partial | missing | missing | partial | missing | Bottom mounting slots and sticker dimensions. |
| Standard | `juniper-mx204` | partial | partial | missing | missing | missing | missing | Side/top/bottom rails and timing port mm spacing. |
| Standard | `mc-1000-sc-sm-bidi-a` | partial | partial | missing | missing | partial | missing | Specific brand OEM faceplate photo (fixed SC BiDi vs SFP cage MC220L). |
| Standard | `mc-1000-sc-sm-bidi-b` | partial | partial | missing | missing | partial | missing | Specific brand OEM faceplate photo (fixed SC BiDi vs SFP cage MC220L). |
| Standard | `splitter-fbt-1x2-asymmetric` | partial | missing | missing | missing | missing | missing | Confirm target package style (mini ABS vs bare steel tube). |
| Standard | `splitter-plc-1x16` | partial | missing | missing | missing | missing | missing | Supply exact OEM cassette/rack panel datasheet. |
| Standard | `splitter-plc-1x2` | partial | missing | missing | missing | missing | missing | Supply exact OEM ABS/LGX cassette datasheet for precise enclosure dims. |
| Standard | `splitter-plc-1x32` | partial | missing | missing | missing | missing | missing | Supply vendor rack-panel elevation photo for exact SC/APC adapter row pitch. |
| Standard | `splitter-plc-1x4` | partial | missing | missing | missing | missing | missing | Supply exact OEM ABS/LGX cassette datasheet. |
| Standard | `splitter-plc-1x64` | partial | missing | missing | missing | missing | missing | Supply vendor rack-panel elevation photo for exact dual-row SC/APC adapter pitch. |
| Standard | `splitter-plc-1x8` | partial | missing | missing | missing | missing | missing | Supply exact OEM cassette datasheet or photo. |
| Standard | `test-calibration-cube` | verified | verified | verified | verified | verified | verified | Complete |
| Standard | `tp-link-tl-sg108` | partial | partial | missing | missing | partial | missing | Underside wall-mount slot center spacing and rear DC/Kensington slot photo. |
| Standard | `ubiquiti-uisp-router-pro` | partial | partial | missing | missing | missing | missing | Side/top/bottom photos and LCM display bezel mm dimensions. |
| Standard | `vsol-v1600g1-b` | partial | partial | missing | missing | missing | missing | Rear PSU/fan bay photo and side airflow cutout measurements. |
| Standard | `vsol-v2801q` | partial | partial | missing | missing | partial | missing | Bottom sticker/keyhole and side vent photo. |
| Standard | `zte-zxhn-f660` | partial | partial | partial | partial | partial | partial | Specify ISP hardware version (v5/v6/v8) with ruler photos. |
