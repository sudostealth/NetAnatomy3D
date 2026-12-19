# Hardware Research: VSOL V1600D4 (`vsol-v1600d4`)

## Official Sources
- VSOL Product Datasheet (V1600D4 / V1600D4-L): https://www.vsolcn.com/product/4-port-epon-olt-v1600d4
- VSOL Installation & Hardware Manual

## Verified Physical & Electrical Specs
- **Dimensions (W × H × D):** `442 × 43.6 × 200 mm` (1U 19-inch rackmount, `44.45 mm` nominal U height)
- **Weight:** `2.65 – 3.2 kg` (variant dependent; JSON stores `2.6 kg`)
- **Form Factor / Shape:** `box` (1U steel rack chassis with black/dark slate faceplate and 19" rack ears)
- **Power:** `100–240V AC` (`≤ 30–35 W`); `-DP` variant supports dual redundant AC/DC/BBU power modules

## Face-by-Face Inventory

### Front Face (`442 × 44.45 mm`)
Ordered left to right:
1. **Rack Ear (Left):** 19" steel mounting bracket with slotted rack holes.
2. **System LEDs (`PWR`, `SYS`, `ALM`):** Status indicator LED column.
3. **RESET Pinhole (`RST`):** Recessed pinhole reset button.
4. **Management & Console Ports:** `CONSOLE` (RJ45 RS-232) and `AUX` / `ETH` (10/100/1000M RJ45 OOB management).
5. **Downlink EPON Ports (`PON1` – `PON4`):** 4× EPON OLT SFP cages accepting PX20+/PX20++ SC/UPC transceivers, paired with `PON` (green) & `LOS` (red) LEDs.
6. **Copper Uplink Ports (`GE1` – `GE4`):** 4× 1000BASE-T RJ45 uplink ports with link/act LEDs.
7. **Optical Uplink Ports (`GE5/SFP1` – `GE8/SFP4`):** 4× Gigabit SFP (or 2×10G SFP+ on D4-DP) uplink cages.
8. **Rack Ear (Right):** 19" steel mounting bracket.

### Rear Face (`442 × 44.45 mm`)
Ordered left to right:
1. **Ground Terminal (`GND`):** Brass/steel ESD grounding stud with nut.
2. **AC Power Inlet (`100–240V AC`):** IEC C14 fused power socket + rocker power switch (plus secondary DC/AC bay cover on `-DP` variants).
3. **Cooling Fan Exhaust (`FAN 1`, `FAN 2`):** Dual 40 mm chassis exhaust fans with circular wire/honeycomb grilles.

### Top Face (`442 × 200 mm`)
- Galvanized/powder-coated top steel cover with perimeter cover screws (`screw`).

### Bottom Face (`442 × 200 mm`)
- Steel bottom base with 4 rubber feet pads (`foot`) and Base MAC / Serial barcode sticker (`stickerArea`).

### Left & Right Faces (`200 × 44.45 mm`)
- Side ventilation louver/hole arrays (`vent`) and rack-ear screw bosses (`screw`).

## Unverified Items
- Exact horizontal mm offsets of front port banks and rear fan spacing are measured visually from front/rear product photos (`unverified: true`).
