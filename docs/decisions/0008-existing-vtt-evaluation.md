# ADR-0008: Evaluation of building on an existing VTT

- Status: **Proposed** (recommendation: keep own app; owner decides)
- Date: 2026-12-06. Sources checked via web search 2026-12-06; re-verify before acting.

## Context

ADR-0007 left open whether to build on an existing VTT instead of our own app. Brief requirements that
discriminate: server-side secrecy (R4, CLAUDE.md), multi-floor 3D house with articulated containers (R1/R2),
React/tabletop-app integration (R11), private self-hosting, editable/ownable code.

## Options

| Option | Fit | Blockers |
|---|---|---|
| Foundry VTT v14 + 3D Canvas (theripper93) + native Scene Levels + community Ordem Paranormal system | Best overall: mature, self-hosted (Node), 3D maps, multi-floor, OP system + Paranormal Toolkit/FX exist | Proprietary license (one-time GM purchase; premium 3D add-ons paid). Documents are sent to clients and hidden by permission/rendering, so secrecy is client-side (third-party module pages say so; not confirmed in Foundry source). No articulated container/drawer model with item containment out of the box. UI is Foundry's (not React); R11 would become a Foundry module, duplicating sheets/rules the owner's app owns. |
| TaleSpire / Tabletop Simulator | Strong 3D | Desktop/Steam, closed, no server-side secrecy, no web/React embedding. |
| Owlbear Rodeo 2 / Roll20 / similar | Extension SDKs, web | 2D, hosted/closed. |
| Open-source three.js VTTs (e.g., Ajar — AGPL-3.0, React+three, prototype; gTove; TableBlep) | Same stack | Immature/prototype or unmaintained; AGPL obligations; would still need our secrecy model. |

## Decision (recommended)

Keep our own app (ADR-0001/0002). The differentiators — server-enforced secrecy, articulated containment,
cutaway house, React integration — are exactly what existing VTTs lack, and M1/M2 already prove them.
Keep reusing libraries per ADR-0007.

Practical complement (no code impact): the group can play **now** on Foundry + the community Ordem Paranormal
system while this app matures, accepting client-side secrecy. Foundry modules remain a source of UX ideas
(3D Canvas, Levels), never of copied code/assets.

## Reversibility

If the owner prefers Foundry, M3+ work stops; `world-core` projection could only survive as an external
authority service, which Foundry does not natively support. Decide before M3 investment grows.
