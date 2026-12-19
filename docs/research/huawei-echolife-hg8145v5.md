# Hardware Research: Huawei EchoLife HG8145V5 (`huawei-echolife-hg8145v5`)

## Official Sources
- Huawei Product Datasheet & Support: https://support.huawei.com/enterprise/en/access-network/echolife-hg8145v5-pid-22911926
- Quick Start Guide (Wall Mount / Ports / Buttons): https://manuals.plus/m/1a5780425f... (Huawei EchoLife HG8145V5 QSG)

## Verified Physical & Electrical Specs
- **Dimensions (W × H × D):** `173 × 30 × 120 mm` (also shipped in compact `155 × 30 × 105 mm` revision; excluding external antennas and rubber pads)
- **Weight:** ~`0.25 kg`
- **Form Factor / Shape:** `roundedBox` (desktop rounded ABS plastic enclosure with two external pivoting 5 dBi dipole Wi-Fi antennas)
- **Power:** External `12V DC 1.5A` barrel adapter (`max 12 W`)

## Face-by-Face Inventory

### Front Face (`173 × 30 mm`)
- Clean chamfered ABS front bezel with subtle status lip / bottom optical fiber egress channel (`intentionallyEmpty: false` — carries subtle center brand/model text label & bottom optical groove).

### Top Face (`173 × 120 mm`)
- **LED Strip (front edge, left to right):** `POWER`, `PON`, `LOS`, `INTERNET`, `LAN1`, `LAN2`, `LAN3`, `LAN4`, `TEL`, `USB`, `WLAN`, `WPS`.
- Smooth matte white/light-grey ABS top shell with diagonal micro-ventilation slots (`vent`).

### Rear Face (`173 × 30 mm`)
Ordered left to right:
1. **ON/OFF Power Switch:** Push-latch power button (`POWER ON/OFF`).
2. **POWER Jack (`12V DC`):** Barrel power socket (`dc-barrel`).
3. **USB Port (`USB`):** 1× USB 2.0 Type-A (`usbA`).
4. **TEL Port (`TEL`):** 1× RJ11 POTS FXS analog voice jack (`pots-rj11`).
5. **LAN1–LAN4 (`LAN1..LAN4`):** 4× Gigabit RJ45 Ethernet ports (`rj45`).
6. **External Wi-Fi Antennas (Left & Right Rear Hinges):** Dual `5 dBi` hinged dipole antennas (`antenna`).

### Bottom Face (`173 × 120 mm`)
1. **Recessed PON Optical Cavity (`PON`):** Green `SC/APC` single-mode fiber port recessed with rubber bend-radius guide slot (`scApc`).
2. **Wall-Mount Keyhole Slots:** 2× keyhole mounting brackets (`wallBracket`, horizontal spacing ~`90 mm`, `unverified: true`).
3. **Thermal Ventilation Slots:** Slotted bottom airflow grille (`vent`).
4. **MAC / Serial / Default Wi-Fi Sticker:** `stickerArea` with PON SN, MAC, default SSID/key.
5. **Rubber Feet:** 4× rubber anti-slip pads (`foot`).

### Left & Right Faces (`120 × 30 mm`)
- **Right/Side Panel Buttons:** `WPS` tactile button, `WLAN` Wi-Fi toggle button, and recessed `RESET` pinhole (`button`).
- **Side Vents:** Slotted convection airflow vents (`vent`).

## Unverified Items
- Exact mm coordinates of the bottom keyhole slot pitch and recessed SC/APC pocket depth are estimated from QSG diagrams (`unverified: true`).
