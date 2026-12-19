# Hardware Research: Ubiquiti UniFi U6 Pro (`ubiquiti-unifi-u6-pro`)

## Official Sources
- Ubiquiti UniFi U6 Pro Tech Specs: https://store.ui.com/us/en/products/u6-pro
- Ubiquiti U6-Pro Datasheet & Installation Guide: https://dl.ui.com/qsg/U6-Pro/U6-Pro_EN.html

## Verified Physical & Electrical Specs
- **Dimensions:** `Ø 197 × 35 mm` (`197 × 35 × 197 mm`, cylindrical domed ceiling disc)
- **Weight:** `460 g` without mount / `600 g` with mount (later hardware rev `580 g`)
- **Form Factor / Shape:** `disc` (circular tapered polycarbonate ceiling saucer with inset rear mounting well)
- **Power:** IEEE `802.3af` / `802.3at PoE+` (`44–57V DC`, max `13 W`)

## Face-by-Face Inventory

### Top Face (`197 × 197 mm` Disc Dome — Visible Room-Facing Surface)
1. **Matte White Polycarbonate Radome:** Smooth gently domed circular housing.
2. **Central Recessed Status LED Ring (`led-ring`):** Signature recessed circular light ring (`~38 mm` diameter) illuminating white (boot/unadopted) or blue/cyan (adopted & online).

### Bottom / Rear Face (`197 × 197 mm` Ceiling-Facing Surface)
1. **Circular Twist-Lock Ceiling Mount Ring (`wallBracket`):** Recessed keyed mounting bay (`~110 mm` diameter) engaging the ceiling/wall plate.
2. **Recessed Ethernet Port (`eth0`):** 1× 1000BASE-T RJ45 port supporting `802.3at PoE+` angled into the rear cable channel.
3. **Recessed Reset Pinhole (`RESET`):** Adjacent pinhole tactile reset switch (`button`, `recessed-pinhole`).
4. **Perimeter Thermal Vent Ring (`vent`):** Radial ventilation slots around the recessed rear heat-dissipating plate.
5. **MAC / QR / Regulatory Sticker (`stickerArea`):** Recessed bottom plate label showing MAC ID and QR adoption code.

### Front / Rear / Left / Right Profiles (`197 × 35 mm` Curved Perimeter)
- Seamless 360° tapered white disc rim (`intentionallyEmpty: true` on cardinal side views because the round disc profile has no discrete side ports).

## Unverified Items
- Exact dome curvature radius and internal RJ45 pocket offset in mm are modeled from QSG orthographic profiles (`unverified: true`).
