# NetAnatomy 3D — Hardware Coverage Matrix (ADD-0)

Generated automatically by `npm run audit:coverage` on 2026-12-22.

## Inventory Snapshot
- **Devices:** 87
- **Modules:** 13
- **Cables:** 11
- **Connectors:** 8
- **3D Lab Parts:** 8
- **Target checklist:** 40 items — **40 present**, **0 partial**, **0 missing**

## Target Coverage Matrix

| Item | Category | Status | Existing IDs | Notes |
| --- | --- | --- | --- | --- |
| Hub | Active | **present** | `generic-hub-8p-100m` | Active Ethernet hub hardware record found. |
| Repeater | Active | **present** | `generic-copper-repeater-2p`, `generic-optical-regenerator-2p` | Copper repeater and optical 3R regenerator records present. |
| Bridge | Active | **present** | `generic-l2-bridge-2p` | Dedicated Layer-2 bridge hardware record present. |
| Gateway | Active | **present** | `ubiquiti-uisp-router-pro`, `fiberhome-hg6143d`, `generic-sme-gateway`, `huawei-me60-x8`, `rakwireless-rak7289v2`, `generic-vpn-gateway-1u`, `cisco-isr-4331`, `cisco-asr-1001-x` | 14 router/gateway records in catalog. |
| Firewall | Active | **present** | `fortinet-fortigate-60f` | Dedicated firewall appliance present. |
| BRAS/BNG | Active | **present** | `huawei-me60-x8` | Dedicated carrier BRAS/BNG chassis record present. |
| Access Controller / WLC | Active | **present** | `tp-link-omada-oc200` | Dedicated WLC record present. |
| Load Balancer | Active | **present** | `f5-bigip-r2600` | Dedicated load balancer present. |
| Modem / CPE (DSL, Cable, ONT-integrated) | Active | **present** | `generic-vdsl2-modem`, `generic-docsis31-modem`, `bdcom-gp1702-1g`, `fiberhome-hg6143d`, `huawei-echolife-hg8145v5`, `huawei-hg8310m`, `zte-zxhn-f670l`, `zte-zxhn-f660` | DSL/Cable modem and ONT CPE covered. |
| SDN Controller appliance | Active | **present** | `generic-sdn-controller-1u` | SDN controller appliance present. |
| ODF | Passive | **present** | `generic-odf-24f-sc-apc` | Rackmount ODF present. |
| Fiber Patch Panel | Passive | **present** | `corning-cch-01u` | Fiber patch panel present. |
| Copper Patch Panel | Passive | **present** | `commscope-760237040` | Copper patch panel present. |
| Optical Attenuator (fixed + variable) | Passive | **present** | `generic-attenuator-sc-apc-5db`, `generic-attenuator-sc-apc-10db`, `generic-voa-lc-upc` | Attenuator records present. |
| WDM Coupler (CWDM, DWDM, PON WDM / triplexer filter) | Passive | **present** | `generic-cwdm-mux-8ch-1u`, `generic-dwdm-mux-8ch-lgx`, `generic-pon-wdm-triplexer` | WDM coupler records present. |
| Splice Closure | Passive | **present** | `commscope-fosc-400-b2` | Inline/dome splice closure present. |
| FDB / NAP Box | Passive | **present** | `generic-fdb-nap-16p` | FDB/NAP distribution box present. |
| Coaxial Splitter | Passive | **present** | `generic-coax-splitter-4way` | Coaxial splitter present. |
| Patch cord / pigtail / drop cable | Passive | **present** | `utp-cat5e`, `utp-cat6`, `utp-cat6a`, `fiber-sm-g652d-lc-upc-duplex`, `fiber-sm-g652d-sc-upc-simplex`, `fiber-sm-g657a2-sc-apc-patch`, `fiber-mm-om3-lc-upc-duplex`, `fiber-mm-om4-lc-upc-duplex`, `dac-sfp-plus-10g-1m`, `ftth-drop-gjxh-g657a2`, `pigtail-sm-sc-apc`, `patch-cord`, `utp-cable` | 11 cables + 2 3D lab parts. |
| SFP / SFP+ / QSFP+ transceivers | Passive | **present** | `sfp-1g-sx`, `sfp-1g-lx`, `sfp-1g-bidi-1310-1550`, `sfp-1g-bidi-1550-1310`, `sfp-plus-10g-sr`, `sfp-plus-10g-lr`, `sfp-plus-10g-bidi-1270-1330`, `sfp-plus-10g-bidi-1330-1270`, `sfp28-25g-lr`, `gpon-olt-sfp-c-plus` | 13 transceiver modules (+1 3D lab part). |
| Optical Power Meter | Test | **present** | `exfo-fpm-300`, `exfo-fls-300` | OPM instrument present. |
| OTDR | Test | **present** | `exfo-max-730d` | OTDR instrument present. |
| Optical Light Source | Test | **present** | `exfo-fpm-300`, `exfo-fls-300`, `generic-fiber-identifier` | Optical light source present. |
| Visual Fault Locator | Test | **present** | `generic-vfl-pen-650nm` | VFL laser pen present. |
| Fiber Identifier | Test | **present** | `exfo-fls-300`, `generic-fiber-identifier` | Live fiber identifier present. |
| Network Cable Tester | Test | **present** | `fluke-microscanner2` | Network cable tester present. |
| Protocol Analyzer / sniffer | Test | **present** | `generic-protocol-analyzer-1u` | Protocol analyzer present. |
| 19-inch Rack / Cabinet | Infrastructure | **present** | `apc-netshelter-ar3100` | 19-inch rack cabinet present. |
| Chassis / Shelf with line cards | Infrastructure | **present** | `fiberhome-an5516-04`, `huawei-me60-x8`, `huawei-ma5608t`, `zte-zxa10-c320` | Modular chassis with populated cardSlots[] metadata present. |
| PDU | Infrastructure | **present** | `apc-ap9565-pdu` | Rack PDU present. |
| UPS | Infrastructure | **present** | `apc-srt3000rmxli-ups` | UPS record present. |
| Fan Tray | Infrastructure | **present** | `generic-fan-tray-1u-4f` | Fan tray record present. |
| Cable Management Tray / Brush Panel | Infrastructure | **present** | `generic-brush-panel-1u` | Cable management record present. |
| RAKwireless WisGate IoT gateway | Infrastructure | **present** | `rakwireless-rak7289v2` | WisGate IoT gateway present. |
| WLC (Service / Controller) | Service | **present** | `tp-link-omada-oc200` | WLC appliance present. |
| AAA / RADIUS / TACACS+ server | Service | **present** | `generic-aaa-radius-server-1u` | AAA server appliance present. |
| CDN / MEC server | Service | **present** | `generic-cdn-mec-server-2u` | CDN/MEC appliance present. |
| IDS / IPS | Service | **present** | `generic-ids-ips-1u` | IDS/IPS appliance present. |
| VPN Gateway | Service | **present** | `generic-vpn-gateway-1u` | VPN gateway appliance present. |
| 5G core elements (AMF, SMF, UPF appliances) | Service | **present** | `generic-5g-core-amf-1u`, `generic-5g-core-smf-1u`, `generic-5g-core-upf-2u` | 5G core server appliance present. |

## Existing Device Completeness Gaps

- **All 6 reference faces present (no `missing` face):** 51/87
- **Explode tree (`*.parts.json`):** 50/87
- **LED scenario behavior:** 64/87
- **Exact Bangla `typicalIspRole` overlay:** 49/87

| Device ID | Category | 6-Face Ref | Parts JSON | LED Behavior | Bangla Role | Gaps |
| --- | --- | :---: | :---: | :---: | :---: | --- |
| `tp-link-omada-eap610` | `access-point` | ✓ | ✗ | ✓ | ✗ | ref faces partial: top/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `tp-link-tl-sg108` | `switch` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/right/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `ubiquiti-unifi-u6-pro` | `access-point` | ✓ | ✓ | ✓ | ✗ | ref faces partial: top/bottom; no exact Bangla role entry |
| `ubiquiti-uisp-router-pro` | `router` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/right/top/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `mc-1000-sc-sm-bidi-a` | `media-converter` | ✗ | ✓ | ✓ | ✗ | ref faces missing: left/right/bottom; no exact Bangla role entry |
| `mc-1000-sc-sm-bidi-b` | `media-converter` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/right/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `splitter-plc-1x2` | `splitter` | ✗ | ✗ | ✗ | ✗ | ref faces missing: rear/left/right/top/bottom; no `*.parts.json` (explode); no LEDs defined; no exact Bangla role entry |
| `splitter-plc-1x4` | `splitter` | ✗ | ✗ | ✗ | ✗ | ref faces missing: rear/left/right/top/bottom; no `*.parts.json` (explode); no LEDs defined; no exact Bangla role entry |
| `splitter-plc-1x8` | `splitter` | ✗ | ✗ | ✗ | ✗ | ref faces missing: rear/left/right/top/bottom; no `*.parts.json` (explode); no LEDs defined; no exact Bangla role entry |
| `splitter-plc-1x16` | `splitter` | ✗ | ✗ | ✗ | ✗ | ref faces missing: rear/left/right/top/bottom; no `*.parts.json` (explode); no LEDs defined; no exact Bangla role entry |
| `splitter-plc-1x32` | `splitter` | ✗ | ✗ | ✗ | ✗ | ref faces missing: rear/left/right/top/bottom; no `*.parts.json` (explode); no LEDs defined; no exact Bangla role entry |
| `splitter-plc-1x64` | `splitter` | ✗ | ✗ | ✗ | ✗ | ref faces missing: rear/left/right/top/bottom; no `*.parts.json` (explode); no LEDs defined; no exact Bangla role entry |
| `splitter-fbt-1x2-asymmetric` | `splitter` | ✗ | ✗ | ✗ | ✓ | ref faces missing: rear/left/right/top/bottom; no `*.parts.json` (explode); no LEDs defined |
| `vsol-v1600d4` | `olt` | ✗ | ✓ | ✓ | ✗ | ref faces missing: left/right/top/bottom; no exact Bangla role entry |
| `vsol-v1600g1-b` | `olt` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/right/top/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `vsol-v2801q` | `onu` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/right/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `bdcom-p3310c` | `olt` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/right/top/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `bdcom-gp3600-08` | `olt` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/right/top/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `bdcom-gp1702-1g` | `onu` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/right/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `cdata-fd1104s` | `olt` | ✗ | ✗ | ✓ | ✗ | ref faces missing: rear/left/right/top/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `cdata-fd1608s-b0` | `olt` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/right/top/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `cdata-fd511g-x` | `onu` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/right/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `fiberhome-an5006-04` | `olt` | ✗ | ✗ | ✓ | ✓ | ref faces missing: front/rear/left/right/top/bottom; no `*.parts.json` (explode) |
| `fiberhome-an5516-04` | `olt` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/right/top/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `fiberhome-hg6143d` | `onu` | ✓ | ✗ | ✓ | ✗ | ref faces partial: front/rear/left/right/top/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `generic-hub-8p-100m` | `hub-repeater-bridge` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `generic-copper-repeater-2p` | `hub-repeater-bridge` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `generic-optical-regenerator-2p` | `hub-repeater-bridge` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `generic-l2-bridge-2p` | `hub-repeater-bridge` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `generic-sme-gateway` | `router` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `fortinet-fortigate-60f` | `firewall` | ✓ | ✓ | ✓ | ✓ | — |
| `huawei-me60-x8` | `bras` | ✓ | ✓ | ✓ | ✓ | — |
| `tp-link-omada-oc200` | `wlc` | ✓ | ✓ | ✓ | ✓ | — |
| `f5-bigip-r2600` | `load-balancer` | ✓ | ✓ | ✓ | ✓ | — |
| `generic-vdsl2-modem` | `modem` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `generic-docsis31-modem` | `modem` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `generic-sdn-controller-1u` | `sdn-controller` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `generic-odf-24f-sc-apc` | `odf` | ✓ | ✓ | ✗ | ✓ | ref faces partial: front/rear/left/right/top/bottom; no LEDs defined |
| `corning-cch-01u` | `patch-panel` | ✓ | ✓ | ✗ | ✓ | no LEDs defined |
| `commscope-760237040` | `patch-panel` | ✓ | ✓ | ✗ | ✓ | no LEDs defined |
| `generic-attenuator-sc-apc-5db` | `attenuator` | ✓ | ✓ | ✗ | ✓ | ref faces partial: front/rear/left/right/top/bottom; no LEDs defined |
| `generic-attenuator-sc-apc-10db` | `attenuator` | ✓ | ✓ | ✗ | ✓ | ref faces partial: front/rear/left/right/top/bottom; no LEDs defined |
| `generic-voa-lc-upc` | `attenuator` | ✓ | ✓ | ✗ | ✓ | ref faces partial: front/rear/left/right/top/bottom; no LEDs defined |
| `generic-cwdm-mux-8ch-1u` | `wdm` | ✓ | ✓ | ✗ | ✓ | ref faces partial: front/rear/left/right/top/bottom; no LEDs defined |
| `generic-dwdm-mux-8ch-lgx` | `wdm` | ✓ | ✓ | ✗ | ✓ | ref faces partial: front/rear/left/right/top/bottom; no LEDs defined |
| `generic-pon-wdm-triplexer` | `wdm` | ✓ | ✓ | ✗ | ✓ | ref faces partial: front/rear/left/right/top/bottom; no LEDs defined |
| `commscope-fosc-400-b2` | `splice-closure` | ✓ | ✓ | ✗ | ✓ | no LEDs defined |
| `generic-fdb-nap-16p` | `fdb-box` | ✓ | ✓ | ✗ | ✓ | ref faces partial: front/rear/left/right/top/bottom; no LEDs defined |
| `generic-coax-splitter-4way` | `coax-splitter` | ✓ | ✓ | ✗ | ✓ | ref faces partial: front/rear/left/right/top/bottom; no LEDs defined |
| `exfo-fpm-300` | `test-instrument` | ✓ | ✓ | ✓ | ✓ | — |
| `exfo-fls-300` | `test-instrument` | ✓ | ✓ | ✓ | ✓ | — |
| `exfo-max-730d` | `test-instrument` | ✓ | ✓ | ✓ | ✓ | — |
| `generic-vfl-pen-650nm` | `test-instrument` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `generic-fiber-identifier` | `test-instrument` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `fluke-microscanner2` | `test-instrument` | ✓ | ✓ | ✓ | ✓ | — |
| `generic-protocol-analyzer-1u` | `test-instrument` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `apc-netshelter-ar3100` | `rack` | ✓ | ✓ | ✗ | ✓ | no LEDs defined |
| `apc-ap9565-pdu` | `pdu` | ✓ | ✓ | ✗ | ✓ | no LEDs defined |
| `apc-srt3000rmxli-ups` | `ups` | ✓ | ✓ | ✓ | ✓ | — |
| `generic-fan-tray-1u-4f` | `fan-tray` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `generic-brush-panel-1u` | `cable-management` | ✓ | ✓ | ✗ | ✓ | ref faces partial: front/rear/left/right/top/bottom; no LEDs defined |
| `rakwireless-rak7289v2` | `iot-gateway` | ✓ | ✓ | ✓ | ✓ | — |
| `generic-aaa-radius-server-1u` | `server-appliance` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `generic-cdn-mec-server-2u` | `server-appliance` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `generic-ids-ips-1u` | `server-appliance` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `generic-vpn-gateway-1u` | `server-appliance` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `generic-5g-core-amf-1u` | `server-appliance` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `generic-5g-core-smf-1u` | `server-appliance` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `generic-5g-core-upf-2u` | `server-appliance` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `cisco-catalyst-2960x-24ts-l` | `switch` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/right/top/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `cisco-isr-4331` | `router` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/right/top/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `cisco-asr-1001-x` | `router` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/right/top/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `juniper-mx204` | `router` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/right/top/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `huawei-ma5608t` | `olt` | ✗ | ✗ | ✓ | ✗ | ref faces missing: top/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `huawei-s5720-28p-li-ac` | `switch` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/right/top/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `huawei-echolife-hg8145v5` | `onu` | ✓ | ✓ | ✓ | ✓ | ref faces partial: front/rear/left/right/top/bottom |
| `huawei-hg8310m` | `onu` | ✗ | ✗ | ✓ | ✓ | ref faces missing: left/right/bottom; no `*.parts.json` (explode) |
| `zte-zxa10-c320` | `olt` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/right/top/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `zte-zxhn-f670l` | `onu` | ✓ | ✗ | ✓ | ✗ | ref faces partial: front/rear/left/right/top/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `zte-zxhn-f660` | `onu` | ✓ | ✗ | ✓ | ✗ | ref faces partial: front/rear/left/right/top/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `mikrotik-ccr2004-1g-12s-2xs` | `router` | ✗ | ✓ | ✓ | ✗ | ref faces missing: left/right/top/bottom; no exact Bangla role entry |
| `mikrotik-ccr2116-12g-4s+` | `router` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/right/top/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `mikrotik-crs326-24g-2s+` | `switch` | ✗ | ✓ | ✓ | ✗ | ref faces missing: left/right/top/bottom; no exact Bangla role entry |
| `mikrotik-hex-rb750gr3` | `router` | ✗ | ✗ | ✓ | ✗ | ref faces missing: bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `mikrotik-hap-ax2` | `access-point` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/right/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `mikrotik-rb5009` | `router` | ✗ | ✗ | ✓ | ✗ | ref faces missing: left/bottom; no `*.parts.json` (explode); no exact Bangla role entry |
| `test-calibration-cube` | `calibration` | ✓ | ✗ | ✗ | ✓ | no `*.parts.json` (explode); category `calibration` not in LED scenario matrix |
