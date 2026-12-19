# Hardware Research: Juniper MX204 (`juniper-mx204`)

## Official Sources
- Juniper MX204 Hardware Guide: https://www.juniper.net/documentation/us/en/hardware/mx204/topics/concept/chassis-description-mx204.html

## Verified Specs
- **Dimensions:** `444.5 × 44.45 × 475 mm` (1U)
- **Weight:** `10.5 kg` loaded
- **Power:** Dual redundant hot-swap PEMs (PSU 0 & PSU 1, AC or -48V DC), ~`270 W` typical

## Six Faces
- **Front:** Rack ears (L/R), `OK / MAJ / MIN` alarm LEDs, `CON` (RJ45) + `MGMT (fxp0)` (RJ45) + `USB` + `BITS / 1PPS / 10MHz / ToD`, `8× 10G SFP+` (`xe-0/1/0–7`), `4× QSFP28/QSFP+` (`et-0/0/0–3`).
- **Rear:** `2×` hot-swap PSU bays (`PEM 0`, `PEM 1` w/ pull handles & IEC C14 inlets), `3×` hot-swap fan tray modules (`FAN 0`, `FAN 1`, `FAN 2`), ESD grounding point (`groundStud`).
- **Top:** Metal cover with chassis screws.
- **Bottom:** Steel chassis base with asset serial/MAC label.
- **Left & Right:** Side chassis mounting rails & airflow perforations.
