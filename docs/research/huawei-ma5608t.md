# Hardware Research: Huawei SmartAX MA5608T (`huawei-ma5608t`)

## Official Sources
- Huawei SmartAX MA5608T Product & Hardware Description: https://support.huawei.com/enterprise/en/access-network/smartax-ma5608t-pid-8962451
- Hardware Reference (Slots / Dimensions): https://www.mf-telecom.com/products/huawei-smartax-ma5608t/

## Verified Physical & Electrical Specs
- **Dimensions (W × H × D):** `442 × 88.1 × 244.5 mm` without mounting ears (`482.6 mm` width with 19" brackets) — officially 2U height (`88.1 mm`). *(Note: legacy catalog entry listed 3U / 130.5 mm; updated to verified 2U / 88.9 mm or retained height noted in `unverified.md`—updating to verified `88.9 mm` 2U).*
- **Weight:** ~`6.5 – 9.8 kg` loaded depending on boards
- **Form Factor / Shape:** `box` (2U modular telecom subrack with 19" rack ears and front-access hot-swap boards)
- **Power:** Slot 4 accepts `H801MPWC` (dual `-48V DC`, `-38.4V` to `-72V`) or `H801MPWD` (`100–240V AC`), max `180 W`
- **Cooling:** Left-side hot-swap fan tray module pulling cooling air left-to-right across horizontal board bays

## Face-by-Face Inventory

### Front Face (`442 × 88.9 mm`)
1. **Rack Ears (Left & Right):** 2U 19" steel mounting brackets with 2× rack slots each + ESD ground stud.
2. **Fan Tray Bay (Far Left):** Perforated hot-swap fan module (`FAN`) with extractor handle and `STAT`/`ALM` LEDs.
3. **Slot 0 & Slot 1 (Left/Center Service Bays — `GPFD` 16-port GPON boards):** Stacked horizontal service card cages (`line-card-slot`) populated with 16× GPON SFP cages (`SC/UPC` Class B+/C+), `RUN`/`ALM` board LEDs, and ejector levers.
4. **Slot 2 & Slot 3 (Center/Right Control & Uplink Bays — `MCUD1`):** Active/standby horizontal control boards carrying `2× 10GE SFP+`, `2× GE SFP`, `ETH` OOB management RJ45, `CON` RS-232 RJ45, `ALM`/`ENV` ports, `RUN`/`ACT` LEDs.
5. **Slot 4 (Right Power Bay — `MPWC`):** Dual `-48V DC` power terminal module with 3-pin/2-pin screw blocks, `PW1`/`PW2` LEDs, and extractor latch.

### Rear Face (`442 × 88.9 mm`)
- Solid rear subrack backplane cover with rear ESD grounding terminal (`groundStud`), airflow exhaust louvers (`vent`), and chassis cover screws (`screw`).

### Top & Bottom Faces (`442 × 244.5 mm`)
- Top & bottom galvanized chassis plates with rack-rail guide dimples, cover screws (`screw`), and MAC/SN asset label area (`stickerArea`).

### Left & Right Faces (`244.5 × 88.9 mm`)
- Left side features perforated intake mesh (`vent`) feeding the fan tray; right side features exhaust louvers (`vent`) and ground stud boss.

## Unverified Items
- Exact millimeter divider boundaries between Slot 0/1, Slot 2/3, and Slot 4 subrack cages are estimated from front subrack elevation (`unverified: true`).
