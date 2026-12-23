# Network Layers Lab (`/layers`) — Content & Standards Reference

This document records the authoritative standards, layer mappings, boundary cases, and simulation rules behind the `/layers` interactive learning lab.

## Standards Referenced
- **ISO/IEC 7498-1** — Information technology — Open Systems Interconnection — Basic Reference Model (OSI 7-Layer Model: §7.1 Application through §7.7 Physical).
- **RFC 1122** — Requirements for Internet Hosts — Communication Layers (TCP/IP 4-Layer Model: Link, Internet, Transport, Application).
- **IEEE 802.3 / 802.1Q / 802.1w / 802.3ad** — Ethernet PHY/MAC, VLAN tagging, RSTP, LACP.
- **ITU-T G.984.2 / G.984.3 / G.988** — GPON PMD optics, TC/GEM framing, and OMCI management.
- **IEEE 802.3ah** — EPON MPCP discovery/registration, LLID framing, and OAM management.
- **RFC 791 / RFC 8200 / RFC 9293 / RFC 768 / RFC 1035 / RFC 9110** — IPv4, IPv6, TCP, UDP, DNS, and HTTP core specifications.
- **SFF-8472** — Optical transceiver Digital Diagnostics Monitoring (DDM/DOM).

## Model Alignment
| OSI 7-Layer (ISO/IEC 7498-1) | 5-Layer Hybrid | TCP/IP 4-Layer (RFC 1122) | Typical PDU |
| --- | --- | --- | --- |
| 7 · Application | 5 · Application | Application | Data |
| 6 · Presentation | 5 · Application | Application | Data |
| 5 · Session | 5 · Application | Application | Data |
| 4 · Transport | 4 · Transport | Transport | Segment (TCP) / Datagram (UDP) |
| 3 · Network | 3 · Network | Internet | Packet |
| 2 · Data Link | 2 · Data Link | Link (Network Access) | Frame |
| 1 · Physical | 1 · Physical | Link (Network Access) | Bits |

## Boundary Cases Explicitly Flagged
Real-world ISP protocols do not always fit cleanly inside a single textbook layer. Every debatable item is labeled `"boundary case"` in both data files and UI:
- **Auto-negotiation & PoE (L1/L2)** — FLP pulses and PD electrical classification occur in L1; LLDP power negotiation touches L2.
- **ARP (RFC 826, L2/L3)** — Travels directly inside Ethernet frames (`0x0806`) with no IP header, yet resolves L3 IP addresses to L2 MACs.
- **PPPoE (RFC 2516, L2/L3)** — Discovery/session runs inside Ethernet frames (L2), while negotiating IP addresses and auth (L3/L7).
- **MPLS (L2/L3, "L2.5")** — 32-bit shim label sits between L2 Ethernet and L3 IP headers.
- **NAT / CGNAT (RFC 3022 / 6598, L3/L4)** — Rewrites IPv4 addresses (L3) alongside TCP/UDP port blocks (L4).
- **VPNs & IPsec (L3/L4)** — IPsec ESP runs at L3; WireGuard/OpenVPN encapsulate over UDP/TCP (L4).
- **QUIC / HTTP3 (RFC 9000, L4/L6/L7)** — Runs over UDP (L4) with built-in TLS 1.3 encryption (L6) and HTTP/3 streams (L7).
- **TLS 1.3 (RFC 8446, L4/L6/L7)** — Provides conceptual L6 encryption between TCP (L4) and HTTP (L7).
- **DHCP (RFC 2131, L2/L3/L4/L7)** — Uses UDP 67/68 and L2 broadcasts to configure L3 IP addressing.

## Data Architecture (`/src/data/layers/`)
- `schema.ts` — Zod schemas validating layers, model groups, protocol headers, device mappings, quiz questions, drag-and-drop items, and troubleshooting tickets.
- `layers.en.json` & `layers.bn.json` — Complete English and Bangla definitions for OSI 1–7, Hybrid 5, and TCP/IP 4.
- `headers.json` — Field-level specs for Ethernet II (+ FCS trailer), 802.1Q VLAN tag, GPON GEM, IPv4, TCP, UDP, DNS, and HTTP.
- `deviceMapping.json` — Maps verified catalog device IDs (checked against `/src/data/devices/*.json` in automated tests) to processed layers and deepest layer.
- `quizzes.json` — 35 bilingual quiz questions (5 per layer), 12 drag-and-drop device sorting items, and 7 troubleshooting tickets.
- `src/sim/layers/layerSimulation.ts` — Headless `SimulationEngine` path trace runner (`PC → MC → Switch → OLT → Splitter → ONU → Router → BNG → Web Server`) and live `TeachSimState` diagnostic tool evaluators.

## Progress & Badges
Progress persists in `useLearnStore` (`netanatomy-learn-progress-v1` in `localStorage`):
- `osi-layer-1` through `osi-layer-7`: earned by answering all 5 questions correctly for that layer.
- `osi-device-sorter`: earned by correctly sorting at least 8 devices onto their core OSI layers.
- `osi-layer-detective`: earned by solving at least 5 troubleshooting symptom tickets using real simulated diagnostics.
