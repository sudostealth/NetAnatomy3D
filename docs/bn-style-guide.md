# NetAnatomy 3D — Bangla (বাংলা) Localization Style Guide

This document defines the terminology, typography, number-formatting, and 3D-overlay conventions used across the Bangla (`bn`) localization of **NetAnatomy 3D**.

## 1. Core Principles

1. **Natural, plain technical Bangla** — Write clear, direct Bangla as used by Bangladeshi ISP, NOC, and FTTH field engineers. Avoid overly literary or stiff literal translations.
2. **Keep standard engineering acronyms and identifiers in English** — Never transliterate acronyms, CLI commands, model numbers, port silkscreens, or SI units into Bangla script.
3. **Give Bangla context alongside unfamiliar technical terms** — Example: `LOS (সিগন্যাল হারানো)`, `APC 8° (সবুজ)`, `পাস (PASS)`, `ফেইল (FAIL)`.
4. **Never render Bangla in WebGL/SDF `<Text>`** — All Bangla labels, hotspot tooltips, callouts, and overlays must use HTML DOM elements so browser HarfBuzz/CoreText shaping renders Bengali conjuncts (`যুক্তাক্ষর`) properly.

## 2. Typography & Rendering

- **Primary font**: `Noto Sans Bengali` (`@fontsource/noto-sans-bengali`, weights `400`, `500`, `600`, `700`) with `font-display: swap` and Bengali + Latin subsets.
- **Fallback font**: `Hind Siliguri` (`@fontsource/hind-siliguri`, weights `400`, `500`, `600`).
- **Line-height & tracking** (applied via `html[lang='bn']` in `src/index.css`):
  - Body, paragraphs, and list items: `line-height: 1.7` (prevents clipping of upper/lower vowel signs `কার` and subscript conjuncts `ফলা`).
  - Headings (`h1`–`h4`): `letter-spacing: 0` and `line-height: 1.38`.
- **Conjunct verification targets**:
  - `ক্ষ` — e.g., `সুরক্ষামূলক`, `পরীক্ষা`, `অক্ষর`
  - `স্ট` — e.g., `স্টার`, `স্ট্রেইন`, `স্টিক`
  - `ত্র` — e.g., `ক্ষেত্রে`, `ত্রুটি`, `নিয়ন্ত্রণ`

## 3. Digits Toggle (`০১২` ↔ `012`)

- Users can toggle Bangla digits (`০১২৩৪৫৬৭৮৯`) vs. Latin digits (`0123456789`) from both the header language dropdown and the mobile drawer (`০১২ / 012`), persisted in `localStorage`.
- All UI counts, percentages, durations, optical loss values, and GitHub star counts route through `n()` (`useLocale`) or `formatGitHubCount()`.
- Model names (`CCR2004-1G-12S+2XQ`, `V1600D4`), CLI commands (`/interface ethernet monitor`), wavelengths in silkscreens (`1310nm`, `1490nm`), and SI units (`mm`, `dBm`, `nm`, `km`, `W`, `Gbps`) keep standard engineering formatting.

## 4. Sentence Chunking Rule

Bangla uses the **dari** (`।`) as its sentence terminator. Any client-side text chunker (such as `splitIntoChunk` in `LearnPage.tsx`) must split on `/[^.!?।]+[.!?।]+(?:\s|$)/g`.

## 5. Chosen Terminology Glossary

| English Term | Bangla Translation / Convention | Notes |
| --- | --- | --- |
| Overview | সারসংক্ষেপ | Primary nav / overview tab |
| Catalog | ক্যাটালগ | Hardware catalog route |
| Hardware Catalog | হার্ডওয়্যার ক্যাটালগ | Page title |
| Parts Lab | পার্টস ল্যাব | Sub-assembly 3D lab |
| 3D Lab | ৩ডি ল্যাব | Full device inspector lab |
| Explore Hardware | হার্ডওয়্যার দেখুন | Primary CTA |
| Open in 3D | ৩ডি-তে খুলুন | Catalog card action |
| Compare | তুলনা | Side-by-side comparison |
| Connect | সংযোগ | Port-to-port compatibility lab |
| Learn Academy | শেখার একাডেমি | Guided course & drills |
| Fault Scenarios | ফল্ট সমাধান | Troubleshooting drills |
| Glossary | পরিভাষা কোষ | A–Z technical dictionary |
| Filters | ফিল্টার | Filter drawer button |
| Search | খুঁজুন | Command palette & search inputs |
| Ports | পোর্ট | Physical ports tab |
| Optical Modules / Optics | অপটিক্যাল মডিউল / অপটিকস | SFP, SFP+, QSFP+, PON modules |
| Patch Cord | প্যাচ কর্ড | Flexible fiber cord |
| Splitter | স্প্লিটার | PLC optical splitter |
| Media Converter | মিডিয়া কনভার্টার | Copper-to-fiber converter |
| Router | রাউটার | Core/edge/subscriber router |
| Switch | সুইচ | Access/aggregation switch |
| Core Router | কোর রাউটার | Device role |
| Edge Router | এজ রাউটার | Device role |
| Aggregation Switch | অ্যাগ্রিগেশন সুইচ | Device role |
| Access Switch | অ্যাক্সেস সুইচ | Device role |
| Access Point | অ্যাক্সেস পয়েন্ট | Wi-Fi AP category/role |
| Optical Power Budget | অপটিক্যাল পাওয়ার বাজেট | dB loss budget calculation |
| Power Margin | পাওয়ার মার্জিন | Remaining dB headroom |
| Rx Sensitivity | Rx সংবেদনশীলতা | Minimum detectable optical power |
| Total ODN Loss | মোট ODN লস | Cumulative fiber/splitter/splice loss |
| Fusion Splice | ফিউশন স্প্লাইস | Joined fiber splice |
| Unverified | যাচাই হয়নি | Spec provenance badge |
| Verified | যাচাইকৃত | Spec provenance badge |
| PASS | পাস (PASS) | Link compatibility pass |
| FAIL | ফেইল (FAIL) | Link compatibility fail |
| WARN | সতর্কতা | Low margin / partial match |
| LOS | LOS (সিগন্যাল হারানো) | Keep `LOS` acronym intact |
| OLT / ONU / SFP+ / VLAN / PPPoE / APC / UPC | Keep in English | Engineering standard terms |
| Root Cause | মূল কারণ | Fault diagnosis explanation |
| Resolution Steps | সমাধানের ধাপসমূহ | Field fix checklist |
| Field rule | ফিল্ডের নিয়ম | Lesson callout label |
| Read more | আরও পড়ুন | Accordion disclosure |
| Progress | অগ্রগতি | Learn Academy popover |
| Badges | ব্যাজ | Completion rewards |
| Reset View | ভিউ রিসেট | 3D camera reset |
| Screenshot | স্ক্রিনশট | Viewport capture |
| Star on GitHub | গিটহাবে স্টার | Header & footer GitHub link |
| Back to top | উপরে ফিরুন | Footer action |

## 6. Terms Intentionally Kept in English

- Protocol & hardware acronyms: `ISP`, `NOC`, `FTTH`, `FTTX`, `PON`, `GPON`, `EPON`, `XPON`, `OLT`, `ONU`, `ONT`, `SFP`, `SFP+`, `SFP28`, `QSFP+`, `QSFP28`, `RJ45`, `SC`, `LC`, `FC`, `ST`, `APC`, `UPC`, `PLC`, `ODF`, `ODN`, `BRAS`, `BNG`, `IIG`, `NTTN`, `VLAN`, `PPPoE`, `BGP`, `OSPF`, `DDM`, `DOM`, `LOS`, `TX`, `RX`, `BiDi`, `WDM`, `SMF`, `MMF`, `PoE`, `CLI`, `LED`, `PSU`, `CPU`, `RAM`, `ASIC`, `SoC`, `PHY`, `PCB`, `BOSA`, `TOSA`, `ROSA`, `EMI`, `ABS`, `PVC`, `LSZH`, `UTP`, `S-FTP`.
- Units: `mm`, `cm`, `m`, `km`, `µm`, `nm`, `dB`, `dBm`, `W`, `V`, `Mbps`, `Gbps`, `G`.
- Vendor/product names and chassis silkscreen text: `MikroTik`, `Cisco`, `Huawei`, `ZTE`, `VSOL`, `BDCOM`, `C-Data`, `TP-Link`, `CCR2004`, `V1600D4`, etc.
- CLI commands & configuration snippets.
