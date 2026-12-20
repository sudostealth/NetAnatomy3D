# Phase C Screen-Recording Script — NetAnatomy 3D Labs

Target duration: **~75 seconds** (smooth 1080p, 60 fps, desktop browser)

## 1. Bright, Lively LED Simulation (0:00 – 0:30)
1. Open `/device/mikrotik-ccr2004-1g-12s-2xs`.
2. Pause 2 seconds on the default iso shot so viewers see the crisp 1U chassis and glowing front LED domes (no lid flicker, clean soft bloom).
3. Click the **Ports** tab — the LED Legend & Live Simulator is open with color chips, generic indicators, and live status.
4. Click **LED size boost → x2** so every indicator is unmistakable from full-chassis distance.
5. Trigger scenarios in order, pausing 2–3 s each as the camera glides smoothly toward the front LED bank:
   - **Booting** (show timed amber→green POST cascade)
   - **100M Negotiation** (show amber copper link)
   - **Link Flapping** (rapid amber/green blink)
   - **Overheat** (red thermal alert + accelerated cooling fans)
   - **PSU Fail** (red/amber power fault)
6. Highlight the **"What the NOC should do"** action line and hover one LED row to show bidirectional highlight on the 3D faceplate.
7. Briefly jump to `/device/huawei-echolife-hg8145v5` and click **LOS** to show the bright red blinking LOS alarm on a subscriber ONU.

## 2. Accurate Explode View & Assembly Guide (0:30 – 0:55)
1. Return to `/device/mikrotik-ccr2004-1g-12s-2xs` → **More → Internals**.
2. Point out the honest `"Generic internal layout (illustrative)"` disclaimer badge.
3. Slowly drag **Explode View** from `0%` to `100%` — showcase staggered outer-first lift (M3 screws rotate off first, top cover lifts, PSU & fans slide out, AL32400 finned heatsink & PCB remain crisp inside) with numbered HTML/SVG leader-line labels.
4. Hover **Dual Redundant AC PSU Modules** in the Parts List — show the hover info card and dimming of unrelated parts.
5. Click **Assemble Step-by-Step → Play** — let the chassis reassemble piece by piece with tool instructions and subtle click audio.
6. Switch the header language toggle to **বাংলা (BN)** for 3 seconds to confirm all leader-line labels, step counts, and disclaimers render crisply in Bangla.
7. Click **Copy CSV** on the BOM Export card.

## 3. Free Canvas Panning & Controls (0:55 – 1:15)
1. Switch back to English and click **Move** in the floating bottom toolbar pill.
2. Left-drag the hardware left, right, up, and down smoothly across the canvas.
3. Press the **Arrow keys** to nudge-pan and **`+` / `-`** to zoom in and out.
4. Click **Re-center** (or press **`R`**) to smoothly restore the centered framing.
5. Open `/lab` (**Parts Lab**), toggle **Move**, and pan around the connector assembly to confirm unified controls across both labs.
