# Reference Registry Report (`docs/reference-registry-report.md`)

Generated for Phase **FID-0** (Dec 2026). All downloaded photos and user-uploaded images under `/reference-intake/` are **PRIVATE REFERENCE ONLY** (never shipped as textures, zero brand logos or copyrighted artwork).

## Summary Status

| Device ID | Status | Panel Diagram | LED Table | Dimensions | Power Input | Variant / Naming Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `tp-link-mc220l` | **found** | Yes | Yes (`PWR`, `FX Link`, `TP Link`, `RX`) | 94.5 × 27 × 73 mm | 9V DC 0.6A | Real TP-Link SKU + `FORCE/AUTO` switch |
| `generic-mc-1g-dual-sc-utp` | **found** | User photo 1 | Yes (`1000M`, `100M`, `Link/Act`, `FDX`, `PWR`, `FX`) | 94.5 × 26.2 × 70.5 mm | 5V DC 1A | Generic reference design (no invented brand SKU) |
| `generic-mc-sfp-to-sfp` | **found** | User photo 3 | Yes (`PWR`, `LINKA`, `LINKB`) | 94.5 × 26.2 × 70.5 mm | 5V DC 1A | Generic dual-SFP reference design |
| `mc-1000-sc-sm-bidi-a` | **found** | Reference | Yes (`PWR`, `FX`, `TP`, `FDX`, `1000M`, `100M`) | 94.5 × 27 × 73 mm | 9V DC 0.6A | Relabeled from hybrid `MC220L-BiDi-A` to Generic WDM Side A |
| `mc-1000-sc-sm-bidi-b` | **found** | Reference | Yes (`PWR`, `FX`, `TP`, `FDX`, `1000M`, `100M`) | 94.5 × 27 × 73 mm | 9V DC 0.6A | Relabeled from hybrid `MC220L-BiDi-B` to Generic WDM Side B |
| `mikrotik-ccr2004-1g-12s-2xs` | **found** | Yes | Yes | 443 × 44 × 224 mm | Dual AC 100-240V | Official quick guide + manual verified |
| `huawei-ma5608t` | **found** | Yes | Yes | 442 × 88 × 233.5 mm | DC -48V | 2 service slots + control/power boards |
| `vsol-v1600d4` | **partial** | Yes | Missing | 442 × 43 × 200 mm | AC 100-240V / DC -48V | Variant conflict: split `V1600D4-L` (2+2) vs `V1600D4-DP` (4+4) |

## Photos / Confirmations Needed from User

1. Please save/re-attach your 3 private reference PNGs locally into:
   - `/reference-intake/_user-photos/mc-dual-sc-utp.png`
   - `/reference-intake/_user-photos/mc-atop-10gtek.png`
   - `/reference-intake/_user-photos/mc-sfp-to-sfp.png`
   (They were referenced by filename in your prompt without embedded image bytes, so `/dev/fidelity` also provides a drag-and-drop private local photo loader for immediate side-by-side scoring!)
2. **Next batch (Batch 2 — ONU/ONT)**: If you have rear/bottom sticker photos of `HG8145V5`, `HG8310M`, `ZXHN F670L`, or `V2801Q`, upload them to verify vent grids and LED light pipes before we remodel Batch 2.
