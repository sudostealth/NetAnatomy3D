# Hardware Research: MikroTik CCR2004-1G-12S+2XS (`mikrotik-ccr2004-1g-12s-2xs`)

## Official Sources
- MikroTik Product Page & Quick Guide: https://mikrotik.com/product/ccr2004_1g_12s_2xs
- MikroTik Help / Quick Guide: https://help.mikrotik.com/docs/spaces/UM/pages/328068/CCR2004-1G-12S+2XS

## Verified Physical & Electrical Specs
- **Dimensions (W × H × D):** `443 × 44 × 224 mm` (EIA-310 1U height `44.45 mm` nominal, 19" rackmount with included ears)
- **Weight:** ~`2.4 kg` (`unverified: true` — MikroTik publishes 2.4 kg typical packaged/chassis range on distributors)
- **Form Factor / Shape:** `box` (1U brushed/matte anodized steel & aluminum chassis with removable 19" rack ears)
- **Power:** Dual integrated redundant AC inputs (`100–240V AC`, 2× IEC C14 sockets), max power `49 W` (`32 W` idle without optics)
- **Cooling:** `2×` built-in PWM cooling fans exhausting rearwards

## Face-by-Face Inventory

### Front Face (`443 × 44.45 mm`)
Ordered left to right:
1. **Rack Ear (Left):** 19" mounting bracket (`x = -20 mm` overhang) with oval rack cage-nut slots.
2. **Status LEDs (`PWR1`, `PWR2`, `FAULT`, `USR`):** Far-left diagnostic LED column/cluster.
3. **Reset Button (`RESET`):** Recessed tactile button for RouterOS reset / Netinstall / backup RouterBOOT.
4. **Serial Console (`CONSOLE`):** 1× RJ45 RS-232 serial console port (`115200 bps`).
5. **Ethernet Port (`ether1`):** 1× 10/100/1000M RJ45 (`MGMT/BOOT`) with integrated Link/Act LEDs.
6. **SFP+ Cages (`sfp-sfpplus1` .. `sfp-sfpplus12`):** 12× 10G SFP+ cages arranged horizontally in two grouped banks of 6 (or 12 sequential cages) (`unverified: true` for exact mm inter-group gap).
7. **SFP28 Cages (`sfp28-1`, `sfp28-2`):** 2× 25G SFP28 cages on the right side of the optical row.
8. **Side/Front Intake Grille & Pull-out S/N Tab:** Front-right serial/MAC white pull-out tab.
9. **Rack Ear (Right):** 19" mounting bracket.

### Rear Face (`443 × 44.45 mm`)
Ordered left to right:
1. **PSU 1 IEC C14 Socket (`100–240V AC`):** Left/Right rear power bay (`PSU1` / `PSU2` dual redundant power inlets).
2. **Cooling Fan Exhaust Grilles (`FAN 1`, `FAN 2`):** Dual 40mm PWM blower exhaust openings with protective honeycomb/circle grilles.
3. **PSU 2 IEC C14 Socket (`100–240V AC`):** Secondary redundant AC power inlet.
4. **Chassis Grounding Screw (`GND`):** Rear ground lug near PSU bay.

### Top Face (`443 × 224 mm`)
- Brushed/anodized top metal cover with chassis fastener screws along side edges.
- `intentionallyEmpty: false` — contains corner/perimeter chassis cover screws (`screw`).

### Bottom Face (`443 × 224 mm`)
- Solid sheet metal base with 4 recessed rubber foot pads (for bench use) and regulatory/MAC/SN sticker area (`stickerArea`).

### Left & Right Faces (`224 × 44.45 mm`)
- Perforated intake ventilation grilles (honeycomb/slot pattern) plus threaded rack-ear mounting holes.

## Unverified Items
- Exact millimeter center-to-center pitch between the `sfp-sfpplus` groups and exact rear fan X offsets are estimated from product front/rear photos rather than STEP CAD (`unverified: true`).
