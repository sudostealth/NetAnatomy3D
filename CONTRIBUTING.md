# Contributing to NetAnatomy 3D

Thank you for helping improve **NetAnatomy 3D**! Whether you are verifying real hardware dimensions, adding a new 6-face device, fixing a simulation bug, refining Bangla translations, or writing a new troubleshooting mission, this guide keeps contributions consistent and accurate.

## 1. Local Setup

Prerequisites: Node.js (developed on `v22.24.0`) and npm.

```bash
git clone https://github.com/sudostealth/NetAnatomy3D.git
cd NetAnatomy3D
npm install
npm run dev
```

## 2. Research-First Hardware Policy

Before adding or editing any device under `src/data/devices/*.json` (see [`docs/ADDING_A_DEVICE.md`](./docs/ADDING_A_DEVICE.md)):

1. Consult official manufacturer product pages, datasheets, and hardware installation guides.
2. Document source URLs and a face-by-face inventory in `docs/research/<device-id>.md`.
3. Never invent exact specifications silently — flag estimated values or dimensions with `"unverified": true`.
4. **Zero vendor logos:** Use technical port labels and standard safety icons only (no brand artwork).
5. Use real SKU names when matched to a datasheet, or clearly label generic units as `Generic <type> (reference design)`.

## 3. Verification Checks

Run the checks relevant to your change before opening a pull request:

```bash
npm test                  # Vitest unit suites
npm run lint              # TypeScript type-check (tsc --noEmit)
npm run validate:data     # Zod schemas & cross-file IDs
npm run check:devices     # 6-face dimensions, bounds & port mappings
npm run audit:fidelity    # Regenerate /docs/fidelity-audit.md
npm run i18n:check        # Ensure English & Bangla key parity
npm run ty:check          # Typography & token rules
npm run anime:check       # Anime.js v5 syntax guard
npm run readme:stats      # Update docs/readme-stats.json if counts changed
npm run readme:lint       # Validate README links, alt text & asset budgets
```

If you added or modified device geometry, also run `npm run build:thumbs` and visually inspect the device at `/device/<id>` (keys `1`–`6`) and in the catalog gallery.

## 4. Commit Convention

Use [Conventional Commits](https://www.conventionalcommits.org/):

- `feat:` new feature, lab, device, or mission
- `fix:` bug fix in UI, 3D builder, or simulation engine
- `data:` hardware specs, optics, lessons, or translations
- `docs:` documentation, research notes, or README updates
- `test:` unit or E2E test additions
- `chore:` tooling, scripts, or dependency maintenance

## 5. Pull Request Checklist

- [ ] Changes stay focused and minimal.
- [ ] New/updated devices include a `docs/research/<device-id>.md` note (or `"unverified": true` for estimated specs).
- [ ] English and Bangla strings are both updated (`npm run i18n:check` passes).
- [ ] `npm run lint`, `npm test`, and relevant validation scripts pass.
- [ ] Screenshots attached for UI or 3D visual changes.
- [ ] No API keys, credentials, or large unoptimized assets committed.
