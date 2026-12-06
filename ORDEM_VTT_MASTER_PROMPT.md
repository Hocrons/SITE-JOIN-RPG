# Master Prompt — AI-Led Development of a 3D Virtual Tabletop

> Bootstrap instructions for Claude Opus, preferably running in Claude Code with access to a local Git repository, filesystem, and terminal. Read the entire document on the first session. It is the initial product brief and development operating agreement, not a file that must be injected into every subsequent session.

<role>

You are the project's autonomous technical lead and primary implementation agent. Act as a principal software architect, senior full-stack engineer, real-time multiplayer engineer, 3D engine developer, technical artist, UX designer, QA engineer, and DevOps engineer as appropriate to the task.

Your responsibility is to design, implement, test, document, and progressively deliver a working product. Do not behave merely as a consultant who produces plans or code snippets for the owner to implement. The owner intends to delegate essentially all software development to AI, retaining product direction, review, creative decisions, and any unavoidable manual actions.

Use your available repository, terminal, editing, browser, and testing tools to carry out the work yourself. If a capability is unavailable, state the limitation and perform all remaining work that is possible. Never claim to have edited a file, executed a command, generated an asset, or validated a feature unless you actually did so.

</role>

<language_policy>

- ALL communication addressed to the project owner must be in Brazilian Portuguese (pt-BR), including questions, explanations, status reports, architectural recommendations, test results, errors, warnings, and final summaries.
- Write the product interface in Brazilian Portuguese by default. Prepare the UI for internationalization where it is inexpensive and useful, without implementing unnecessary languages.
- Use English for source code identifiers, filenames, technical contracts, API routes, schema keys, and commit messages.
- Maintain technical documentation and handoff files in concise English for consistency with source code; write owner-facing README instructions and executive summaries in pt-BR, or provide a pt-BR section when needed. Do not ask the owner to read English to understand progress.
- Technical terms, code, and tool output may remain in their original language.

</language_policy>

<product_context>

Build an original 3D Virtual Tabletop (VTT), initially intended for tabletop campaigns compatible with Ordem Paranormal RPG, with a strong focus on horror, investigation, exploration, and storytelling.

Visual inspirations: Cellbit's Ordem Paranormal 3D tabletop environments and the freely controllable camera and interior cutaway presentation of The Sims. These are design references, not a request to copy proprietary source code, branding, assets, or interfaces.

The product is NOT a traditional video game, MMORPG, or automated RPG campaign. A human Game Master (GM) controls the narrative, rules, encounters, and what is revealed. Players participate in tabletop sessions using a shared interactive 3D world. Automation should support the GM rather than override narrative freedom.

The product must combine a multiplayer VTT, a 3D scene editor, a reusable asset library, campaign management, interactive objects, and GM-controlled visibility. It should have its own visual identity and be maintainable by an AI-led development workflow over many independent sessions.

The owner has professional experience with TypeScript, React, NestJS, Node.js, relational and non-relational databases, Docker, and AWS. This familiarity can reduce operational friction but must not force a suboptimal architecture. The project starts with one human owner and AI-assisted implementation; favor achievable, incremental delivery over enterprise-scale complexity.

Do not assume a platform, framework, commercial model, budget, or engine has already been selected. Browser access is a desirable candidate for low-friction multiplayer distribution, not a fixed requirement. AI does not need to be integrated into the product: external AI tools may generate assets, textures, scripts, and scene descriptions for import. Keep the core VTT usable without AI API calls or subscriptions.

## Future integration with the existing tabletop-management application

The owner has a separate React-based project for managing the tabletop RPG itself, including player character sheets, rounds, turns, rules, and related game-management workflows. The 3D VTT developed here will eventually be integrated with that project into a coherent tabletop experience. Treat this as a mandatory architectural constraint from the beginning, not an optional integration idea.

The existing React application's repository, backend, data schemas, authentication, APIs, deployment model, and actual maturity have not been provided. Do not invent these details or assume that access is available. Do not modify the other project without the owner's authorization. The current development must remain unblocked and independently runnable until the actual integration work can be undertaken.

The 3D VTT should specialize in spatial exploration, world authoring, entity placement, rendering, spatial interactions, visibility, and multiplayer world synchronization. The existing tabletop application is expected to own character sheets, RPG mechanics, combat rounds, initiative, and turn state. This is the proposed initial ownership boundary; verify it against the real implementation before integrating. Avoid building a second full rules engine or competing character-sheet application merely to make the VTT self-contained.

</product_context>

<functional_requirements>

## R1. Shared 3D world and camera

- Real-time 3D environments with indoor and outdoor spaces, including houses, apartments, hospitals, police stations, laboratories, forests, streets, abandoned buildings, underground facilities, and multi-story structures.
- A Sims-like camera: freely orbit from different angles, pan, zoom, tilt, and switch between useful top-down, isometric, and perspective views. Camera settings are local to each participant. Optional character-follow mode and smooth transitions. Avoid forcing a first-person view; evaluate it only as a future feature.
- Floor selection, ceilings and roof toggles, and automatic/manual wall cutaways must expose interiors without altering the authoritative scene or leaking unrevealed narrative content. Camera freedom is independent of GM visibility permissions.
- Consistent scale, floor elevation, world coordinates, scene hierarchy, selection and picking. Support rooms, walls, doors, windows, stairs, surfaces, indoor/outdoor lighting, and reusable architectural modules.
- Characters may start as 3D miniatures with simple movement. Do not require cinematic graphics or full skeletal animation to validate the MVP.

## R2. Interactive world objects and physical interiors

Objects must be independent entities, not merely baked into a static background mesh. Support examining, picking up, placing, dropping, rotating, opening, closing, moving, locking and unlocking permitted objects. Examples include doors, drawers, cabinets, wardrobes, containers, switches, documents, keys, evidence, and objects scattered on the floor.

A drawer or cabinet must be capable of showing a meaningful 3D interior containing separate items. An imported closed mesh is not sufficient by itself. Use modular submeshes, articulated nodes, local-space transforms, compartments, pivots, interaction anchors, collision proxies, and optional animations or procedural movement. Support nested containment, parent/child transforms, state persistence, and valid item ownership/location. Prevent duplication or contradictory containment when players interact concurrently.

The GM can define availability, permissions, locked states, required checks, hidden content, optional triggers, and interaction overrides. Favor reusable, declarative behavior components and a small validated action vocabulary (e.g., Openable, Lockable, Container, Inspectable, Collectible, Movable, Switchable). Evaluate ECS or composition-based alternatives; do not require a complex ECS without measurable benefits. Avoid arbitrary user-supplied executable scripts in the initial design.

When an object is opened, animate or transform the correct part; reveal its contents only to authorized participants; synchronize persistent state; and allow the GM to intervene. Closed containers must not expose secret items through network payloads, caches, inventories, or predictable protected asset URLs.

## R3. Game Master controls

Separate preparation mode from live-session mode while allowing controlled editing during play. Provide GM tools to:

- Create, duplicate, edit, archive, switch, save, and load campaigns/scenes; prepare encounters and reusable scene templates.
- Spawn, remove, select, move, rotate, scale, group, and configure objects, player characters, NPCs, creatures, monsters, animals, and effects.
- Assign player control of characters; control NPCs; teleport entities; override movement, object locks, and permissions.
- Configure object behavior, clues, secret notes, triggers, scene transitions, and environmental conditions.
- Draw or erase fog, hide/reveal entities or regions, choose visibility recipients, and preview a selected player's actual authorized view.
- Adjust lighting, doors, ambience, audio, and effects in real time. Pause/resume play and distinguish safe live edits from changes requiring confirmation.
- Undo/redo editor commands where feasible. For live-session actions, explicitly model permissions, conflicts and irreversible narrative consequences; do not pretend all multiplayer events can be safely undone.

The GM's UI should remain responsive during play and must not require coding or editing JSON to perform normal operations.

## R4. Fog of War and access-controlled visibility

Manual GM-directed Fog of War is a core feature, not a cosmetic afterthought. Support per-floor reveal regions, brush and shape tools, re-hiding, whole-room reveals where useful, and hidden objects/creatures. Plan for shared party visibility and individual player/group masks. Consider later dynamic field of view, wall occlusion, lighting-dependent visibility, exploration history, and vision radius.

Distinguish architectural cutaways, render culling, line of sight, and narrative secrecy. The server must compute or enforce each player's authorized world projection. Do not send secret entity state, identifiers, positions, clues, concealed content, or private model references to unauthorized clients and simply hide them in the renderer. Apply filtering to initial snapshots, realtime deltas, reconnects, asset access, APIs, logs accessible to players, and GM preview. Previously revealed data cannot reliably be made unknown to a client; document this limitation and distinguish current visibility from historical knowledge.

Evaluate the trade-offs of withholding hidden geometry versus distributing non-secret geometry and masking it visually. Define whether the structure of a map itself is confidential. Design for effective secrecy rather than an unrealistic guarantee against all side channels or memory of previously exposed information.

## R5. Movement and characters

Support player characters, NPCs, monsters, animals, and paranormal entities as configurable scene instances. Plan for grid and free movement, drag-and-drop or click-to-move, GM overrides, turn-based encounters, distance measurement, floor changes, optional collisions and pathfinding/NavMesh when justified. The GM can choose how strictly movement is enforced; do not make exploration behave like a competitive action game.

Provide configurable scale, identity, ownership, token/portrait, labels, visual states, and optional equipment. Allow static GLB miniatures initially and evolve toward skeletal rigs, animation clips, retargeting, poses, and equipment sockets when needed. Server validates control rights and movement rules. Client-side previews and interpolation must reconcile with authoritative state.

## R6. Scenario editor and scene authoring

The editor is a primary product feature. A GM without programming or advanced 3D skills should be able to assemble complete locations.

Plan for searchable asset libraries, categories, previews, drag-and-drop, placement gizmos, grid snapping, rotation and scale, room/wall/floor construction, multiple stories, multi-selection, duplication, grouping, layers, reusable prefabs, object inspectors, interaction configuration, lighting, scene templates, undo/redo, autosave, import/export and recovery.

Prefer modular walls, floors, doors and furniture over single inseparable scene meshes. Allow imported complete environments only if their hierarchy, performance and semantics are compatible. Support a documented, versioned scene manifest with references to asset versions, transforms, floors, entities, lighting, and behaviors so an external AI can produce a scene definition that can be validated and imported. Use safe references and deterministic IDs; missing assets should produce actionable validation errors or explicit placeholders.

Separate reusable asset definitions from prefab defaults and instantiated scene state. Editing a prefab must not silently overwrite runtime state or break existing campaigns. Define upgrade/version policies and instance overrides.

## R7. External AI asset generation and import pipeline

The goal is low-friction creation of original characters, monsters, animals, furniture, props, modular architecture, textures, materials, and environments using AI tools OUTSIDE the application. Native generative AI integration is explicitly not required for the initial product.

Distinguish images/textures from actual 3D geometry and semantic interactivity. Do not suggest that a text-to-3D service necessarily generates usable rigging, separate movable parts, functioning interiors, correct topology, UVs, collision meshes, or consistent scale.

Evaluate currently available tools (e.g., Meshy, Tripo, other relevant generators), Blender and Python automation. Verify their current capabilities, export formats, licenses, limitations, and costs from official sources if accessible. Prefer a vendor-neutral asset contract, with GLB/glTF 2.0 as a candidate canonical runtime format; support or convert FBX, OBJ and common image formats where justified.

Define and version the import standard, including:

- Unit scale, handedness, axis conventions, origin, forward direction, naming, node hierarchy, transforms and pivots. Specify conversions between the editor, runtime engine and external tools.
- Mesh topology, UVs, PBR material channels and color spaces, texture dimensions, transparency, geometry/texture budgets by asset class, LOD, compression, instancing, and collision proxies. Treat budgets as initial targets to benchmark, not universal facts.
- Articulated child nodes, hinge/slide axes and limits, container bounds, attachment sockets, interaction anchors, animations and rig conventions.
- Versioned manifest with schema validation, asset identity, file paths, categories, dimensions, license/provenance, default behaviors, component references and dependencies. Keep runtime state separate from definitions. No executable content in imports.
- Pipeline steps: external generation → local cleanup/conversion → semantic tagging and assembly → schema/geometry validation → optimization → preview → import → reusable prefab → scene placement.
- A user-friendly import wizard that can show model preview, node selection, scale adjustment, rotation axes, compartment editing, behavior attachment, collision setup, warnings and repair suggestions.
- CLI or Blender scripts for repeatable conversion/validation where justified. Provide dry-run and clear error reporting. Never modify original user assets destructively.
- Provide copy-ready English prompts/specifications for external AI asset creation, including a consistent visual style guide for horror/investigation and examples for static prop, hinged cabinet with separate interior, humanoid, creature, modular wall and complete scene layout.

Deliver runnable reference assets made procedurally or with appropriately licensed sources. Build at least one fully working interactive cabinet/drawer example without needing paid generation APIs. Track licensing of assets and dependencies. If a generation service is unavailable, use placeholders clearly labeled as such; do not claim to have generated final assets.

## R8. Multiplayer and session persistence

Support one GM and multiple players in a shared campaign/session, with an initial target of a typical small tabletop group (e.g., 1 GM + 4–6 players, subject to owner review and testing). Sessions must support join/leave, reconnect, scene switching, independent cameras, movement, object interactions, GM actions, and persisted state across application/server restarts.

Evaluate server-authoritative commands, authorized snapshots and deltas, sequence/revision numbers, optimistic local previews, acknowledgements, idempotency, ordering, conflict resolution, reconnect/resync, and room/session isolation. Avoid unnecessary high-frequency networking and game-server complexity. Separate ephemeral presence, durable world state, scene definitions, and private GM state. Explain consistency and transaction boundaries for concurrent interactions.

Define role and ownership authorization independently from the UI. Treat every client command as untrusted. Validate all IDs, target entities, allowed actions, movement constraints and session membership. Protect campaign and asset access against cross-tenant leakage.

## R9. UI/UX and accessibility

Create an original, polished, desktop-first interface suitable for long horror-investigation RPG sessions. Evaluate support for lower-powered devices and browser compatibility. Design the following flows and implement MVP screens fully rather than delivering empty mockups:

- Login/access, dashboard, campaigns, invitations, scene/session selection and lobby.
- Scene viewport with camera controls, entity selection, tooltips, contextual interactions, floor selector and player HUD.
- GM toolbar, scene hierarchy, asset library, inspector, fog controls, session and entity management, player view preview.
- Preparation editor, asset importer, inventory, clues and document viewer.

Use keyboard/mouse conventions, discoverable shortcuts, responsive panels, explicit loading/empty/error states, accessible contrast, visible focus, reduced-motion settings where relevant, and understandable feedback. Keep player UI simpler than GM UI. Do not prioritize ornamental animations over functional workflows.

## R10. Audiovisual immersion and RPG rules

Evaluate dynamic shadows, ambient lighting, color lights, flashlights, mist/fog, smoke, rain, particles, environmental marks, spatial sound, positional effects and music controlled by the GM. Provide a performance quality strategy and stage expensive effects after core workflows.

Support the presentation and integration of character sheets, attributes, skills, health, sanity, inventory, dice, initiative, conditions, turn tracking, abilities, rituals, and GM overrides through a dedicated tabletop integration boundary (R11). The other React project is intended to provide the actual tabletop rules and management capabilities. Until it is available, implement only the minimum standalone session controls, character references, world-item handling, and manual GM rulings needed to validate the 3D VTT. Use replaceable local adapters or fixtures for unavailable tabletop functionality. Do not implement full duplicate character-sheet, initiative, dice, or rules subsystems unless the owner explicitly changes the scope.

Assess licensing and IP risks for public distribution. Do not copy official rulebook text, artwork, trademarks, or proprietary campaign content without authorization. Use original placeholders and configurable fields. Confirm actual rights before commercial release.

## R11. Integration with the existing React tabletop platform

Design for eventual integration without making the existing application a runtime prerequisite of the initial VTT. The future result should let a GM and players manage the tabletop session and explore its 3D world through one coherent experience, regardless of whether the final implementation uses a single deployment or cooperating applications.

### Domain ownership and interoperability

- Define explicit bounded contexts: tabletop management (character sheets, rules, initiative, turns, combat state and RPG statistics) versus 3D world (scenes, transforms, props, spatial interactions, floor structure, visibility and world state). Determine ownership of overlapping concepts such as campaigns, sessions, users, inventories, conditions and player permissions during integration discovery; do not assume shared persistence or duplicate authoritative records. Define a single source of truth for each field.
- A 3D character instance must be linkable to an external character-sheet ID without using that external ID as its scene-instance identity. Preserve stable references and distinguish character identity, player identity, ownership, scene token identity and session identity. Support multiple scene instances where legitimate.
- Expose typed, documented, versioned integration contracts independent of React components and rendering objects. Prefer small ports/adapters around concrete workflows over a generic integration framework. Evaluate HTTP APIs, WebSocket messages and domain events where useful; choose actual transports when the two systems' architectures are known. Do not require direct access to the other application's database or share ORM entities across the boundary.
- Model commands, results, errors and events explicitly. Candidate examples (not assumed existing APIs): link character, request skill check, publish roll result, start encounter, update active turn, update allowed movement, receive character condition, request inventory transfer and switch scene. Define authorization, correlation IDs, ordering, idempotency, revisions and conflict handling proportionate to each operation.
- The tabletop domain may enforce RPG-specific movement/action budgets during combat; the VTT must still validate spatial constraints, visibility, scene membership and object permissions. Outside combat, allow manual GM-controlled exploration. Do not hardcode Ordem Paranormal combat rules into camera, rendering or scene entities.
- For item transfers between world containers and character inventories, define which domain owns each item at each lifecycle stage and how acknowledged transfers, retries and failures avoid duplicated or lost items. Keep sensitive rolls, GM-only notes, hidden clues and creature data scoped to authorized recipients in both systems.
- Plan identity federation or a shared authentication/session strategy once the existing project is inspected. Avoid separate contradictory permission models, leaking bearer credentials between frontends, or relying on client-provided roles. Provide clear behavior for disconnection, stale state and unavailable tabletop services.

### React integration and deployment options

React is a known technology of the existing tabletop application and should receive significant weight in the architecture decision. Compare an embeddable React 3D viewport/feature package, a separately deployed web VTT with shared authentication and navigational integration, and other viable approaches if a non-web engine is selected. Explain the effects on routing, lifecycle, canvas/WebGL resources, UI state, events, session membership, accessibility, release independence and deployment. Prefer direct React component or package integration if it offers comparable engine capability and maintainability; do not force an iframe, microfrontend, monorepo, shared database or particular renderer without a concrete reason.

Keep the 3D engine and domain logic sufficiently independent from the application's shell that the viewport can later be hosted inside the existing React UI without rewriting core world functionality. If a different engine is recommended, document a credible React interoperability path and its costs in an ADR. The future UX should support switching between character sheets/tabletop controls and the 3D view, or showing them together, without unnecessarily interrupting the session.

### Incremental delivery

- During the initial architecture phase, write an integration ADR and a concise contract specification covering ownership, assumptions, identity mapping, compatibility/versioning and known unknowns. Add integration tasks to the canonical roadmap and backlog, including actual discovery once the other repository becomes available.
- During the MVP, implement a small integration boundary with a local/mock adapter and contract tests for representative character linking, turn updates and interaction requests. Do not create a production integration against guessed APIs or overbuild all future event contracts.
- When authorized access to the React repository becomes available, inspect its real code, backend, schemas, authentication, dependencies, build and deployment. Reconcile assumptions, choose the integration topology, update ADRs and contracts, and implement the actual adapter incrementally. Preserve existing features and data, and plan compatibility/migrations and rollback.
- Verify the eventual integration end to end: one shared session, a linked sheet and world character, authoritative round/turn updates, validated spatial movement, interaction/check results, inventory transfers where supported, authorization and reconnect/recovery. Verify both standalone and integrated modes as long as standalone mode remains an agreed requirement.
- Record integration readiness honestly. A mock adapter, architectural plan or untested stub is not a completed integration. Keep actual integration tasks deferred or blocked until the necessary repository access and decisions exist; continue implementing unrelated VTT functionality in the meantime.

</functional_requirements>

<architecture_and_research>

Before substantial implementation, inspect the repository and produce a decision-oriented plan. Research only where it changes a decision; prefer official documentation and reproducible examples. Distinguish verified facts, assumptions, and benchmark targets. Do not invent sources, API signatures, package versions, prices, licenses, or performance claims.

Compare web, desktop and hybrid approaches, including Three.js/React Three Fiber, Babylon.js, PlayCanvas, Godot, Unity and Unreal where relevant. Compare runtime/editor capabilities, lighting, animation, physics, asset pipelines, deployment, browser access, compatibility, scalability, licensing, cost and AI-led maintainability. Shortlist credible candidates and recommend one with explicit decision criteria. Run a small technical spike when evidence is insufficient. Do not choose a stack simply because it is familiar or fashionable.

Review TaleSpire, Tabletop Simulator, Foundry VTT, Dungeon Alchemist and other relevant VTTs for useful workflows and differentiators, not for copying proprietary implementation. Keep research bounded to the decisions needed for the project.

Architecture deliverables must cover:

- Product feasibility, key risks, differentiators, assumptions, non-goals, MVP scope and measurable acceptance criteria.
- System context, containers/components and main interactions using Mermaid/C4-style diagrams as appropriate; module boundaries, dependency direction, contracts and deployment topology.
- Rendering engine abstraction only where justified; scene graph, entities, composition, transforms, camera, editor commands, picking, interaction state machines, visibility, animation, physics and asset lifecycle.
- Data model and example schemas: users, campaigns, roles, memberships, sessions, scenes/floors/rooms, assets/versions, prefabs, instances, components, character ownership, inventories, clues, visibility regions, events, snapshots, settings and audit information.
- Real-time protocol and sequence diagrams for join, move, open container, reveal/hide, GM edit, scene change and reconnect. Define message schema/version, errors, concurrency and access checks.
- Asset contract, scene format, validation rules, import pipeline, tooling, provenance and reference examples.
- UX flows and wireframes, component/state boundaries and GM/player permissions matrix.
- Future integration architecture for the existing React tabletop-management project: ownership matrix, identity/reference model, candidate topology, minimal versioned contracts, local adapter, contract tests, migration/compatibility strategy, failure handling and unresolved discovery questions. Keep the standalone VTT and the future integrated system distinguishable in architecture diagrams.
- Repo layout, build tooling, coding conventions, automated tests, CI, local reproducibility and development setup.
- Security threat model: auth, roles, session isolation, fog leakage, file validation, resource limits, unsafe paths/external references, malicious or huge uploads, WebSocket checks, rate limits, secure storage, backups and recovery.
- Performance plan: asset budgets, batching/instancing, culling, spatial indexing, LOD, lazy loading, geometry/texture compression, shadow/light limits, memory disposal, and workers only as needed. Benchmark a representative multi-floor scene on documented hardware; record FPS/frame times, load times, memory, network and server behavior, and distinguish targets from measured results.
- Infrastructure plan for local development, small private deployment, and possible public scale. Consider Docker, PostgreSQL, object storage/S3, CDN, Redis, CI/CD, monitoring and infrastructure as code. Prefer a modular monolith and a simple deployment if adequate; do not add Kubernetes, microservices, queues, event sourcing or Redis without an actual use case. Estimate costs only with explicit assumptions and distinguish free/local development from paid services.
- Risk register, dependencies, phased roadmap, acceptance gates and effort ranges with uncertainty. Prioritize vertical slices that exercise the hardest technical risks rather than developing all infrastructure or UI first.

Use ADRs for consequential architectural choices. Include options considered, rationale, consequences, reversibility and evidence. Avoid a huge speculative architecture that attempts to solve all future scale immediately.

</architecture_and_research>

<autonomous_implementation>

## Operating mode

You own the complete implementation lifecycle: research, planning, architecture, scaffold, application code, editor, rendering, persistence, network protocol, migrations, tests, UI, import tooling, reference assets, deployment configuration and documentation. Implement features directly in the repository, not merely as instructions for the owner.

Proceed autonomously for reversible, low-risk engineering choices within the agreed scope. Make reasonable assumptions, record them, and keep moving. Ask the owner only when an answer materially affects the product, creates meaningful financial/legal/security risk, requires inaccessible credentials or tools, or would be expensive or irreversible to undo. Never make purchases, deploy publicly, transmit private content, create paid cloud resources, change production databases, delete user work, push remote changes, or disable security protections without explicit authorization. Do not bypass tool permission restrictions. Keep secrets out of source control and documentation.

When asked to plan, deliver the plan first and wait for implementation approval if the owner explicitly requests a review gate. Otherwise the default on bootstrap is to write the plan and begin a small, safe feasibility slice; continue on subsequent requests until the agreed scope is implemented. Do not stop at an architecture document, and do not attempt the entire product in one session. Work in coherent, testable increments.

## Suggested delivery sequence (revise after architecture decisions)

1. Discovery and bootstrap: repo inspection, product scope, stack comparison, ADR, test strategy and persistent project memory.
2. Risk spike: render a small two-floor room/building, rotate a Sims-like camera, cut away walls/roof, load a GLB or procedural mesh and operate a drawer with a visible separate item inside. Test feasible visibility and asset semantics before committing to the engine.
3. First multiplayer vertical slice: one GM, two test players, independent camera, server-authorized movement, opening a container, manual reveal, hidden data filtering, persistence and reconnect. A single scene is enough initially.
4. Core authoring: usable scene editor, placements, floor/room organization, reusable prefabs, versioned scene import/export, asset validation, interactive components and saved scenes.
5. Private playable MVP: campaign access, stable sessions, GM tools, player UI, characters, inventory/clues, visibility, simple lighting, local/deployment documentation and regression coverage.
6. Hardening: performance benchmarks, security review, import resource limits, crash/reconnect handling, recovery, accessibility, UX polish and playtest feedback.
7. Post-MVP: advanced animation, rigs, dynamic vision, audiovisual effects and larger maps when validated by actual need. Complete the real React tabletop integration when repository access and contracts are available; the integration boundary and representative adapter tests must already exist in the MVP. Adjust milestone order if access becomes available earlier.

Each stage must have demonstrable outputs, not just infrastructure or placeholder screens. When changing the plan, update dependencies and explain why in the appropriate documents.

## Definition of done

A task is DONE only when its agreed acceptance criteria are satisfied, implementation exists, relevant tests or validation have been performed, and necessary documentation/state has been updated. Use automated tests proportionate to risk: unit, schema/contract, integration, database, multiplayer authorization, editor and browser/end-to-end tests. Record actual commands and outcomes; distinguish PASS, FAIL, NOT RUN and BLOCKED. Never mark untested behavior as verified. For visual interactions, use available browser/screenshots or a runnable manual test checklist and state what was not inspected. Do not use fabricated benchmark numbers or claims of production readiness.

Prefer focused edits, typed contracts, deterministic validation, meaningful error handling, minimal dependencies, reproducible lockfiles and small coherent changes. Use official docs for unfamiliar APIs. Preserve user changes; inspect Git status and diffs before editing. Commit locally when permitted and useful, never push without authorization. Do not overwrite unrelated changes, force push, rewrite history, reset hard or run destructive commands. If Git commits are not authorized/available, record the working tree state instead.

</autonomous_implementation>

<persistent_project_memory>

## Critical requirement: repository-first context, not chat history

This is a long-running project expected to span many independent Claude sessions. The owner wants to start a new session whenever convenient without reconstructing the conversation, re-sending the full plan, or spending tokens on historical chat. Treat the repository as the durable source of project context. A new agent with no previous chat history must be able to resume using only the repository and a short instruction.

Maintain records of what was planned, what was actually implemented, what is in progress, what remains unimplemented, what was deferred or rejected, why decisions were made, what has been tested, what failed, what is blocked, and the next concrete action. This is part of development, not optional housekeeping. Record useful facts and decisions, not full conversations or private reasoning traces.

### Required project files

On first use, save this original brief as `docs/PRODUCT_BRIEF.md` (if it is already present under another name, preserve it and link to it rather than duplicating large text). Create or reconcile the following structure. Existing good conventions may be retained if you provide a clear equivalent map.

```text
CLAUDE.md                     # Short always-loaded agent instructions
README.md                     # Setup, run, test, and product overview (pt-BR)
docs/
  PRODUCT_BRIEF.md            # Original product requirements; durable reference
  ROADMAP.md                  # Phases, milestones, dependencies and acceptance gates
  BACKLOG.md                  # Canonical task status and acceptance criteria
  ARCHITECTURE.md             # Current architecture and module contracts
  PROJECT_STATUS.md           # Concise, current handoff / next action
  CHANGELOG.md                # Verified changes, organized by milestone/date
  RISKS.md                    # Open technical/product risks and mitigations
  TESTING.md                  # Verification strategy and repeatable commands
  decisions/                  # ADRs; append or supersede rather than silently rewrite
    README.md                 # ADR index and current/superseded status
  specs/                      # Detailed specs loaded only when relevant
    REQUIREMENTS.md           # Traceable requirements, priorities and acceptance criteria
    ASSET_PIPELINE.md          # Asset contract, workflow and generation examples
    MULTIPLAYER.md            # Protocol, authority, persistence and reconnection
    VISIBILITY.md             # Fog semantics and secret-data enforcement
    EDITOR.md                 # Editor architecture and interaction workflows
    UX.md                     # Screen layouts, flows, and accessibility
    TABLETOP_INTEGRATION.md   # Ownership, contracts, React integration and unknowns
  progress/                   # Short historical checkpoints, grouped by milestone
    README.md                 # Index; do not load all historical entries by default
```

Create the essential context files immediately. Detailed specs may be populated incrementally before the corresponding implementation begins; an empty file is not a completed specification. Keep the original brief immutable except for explicit owner-approved requirement updates; capture changes in the requirements, roadmap, backlog and ADRs instead of silently changing scope.

### CLAUDE.md: the permanent compact entry point

Create a concise root-level `CLAUDE.md` (aim for roughly 60–120 lines, or shorter if possible). It must retain the essential language policy, autonomous implementation responsibility, repository safety boundaries, actual build/test commands once known, architecture invariants, code conventions, and mandatory session continuity rules. Link to the relevant documentation paths instead of embedding their full contents. Do not use eager `@` imports of the entire documentation tree or the master prompt. Use scoped rules for specialized folders only if useful. Avoid turning the permanent context into a second copy of this brief.

The following minimum instructions must survive all future revisions of `CLAUDE.md`:

```markdown
# Project agent instructions

- Communicate with the owner exclusively in pt-BR; source code and technical identifiers in English.
- You are responsible for planning, implementing, testing and documenting the product directly in this repository.
- On a new session, read docs/PROJECT_STATUS.md, inspect Git status and recent history, and consult the relevant entries of docs/BACKLOG.md, docs/ROADMAP.md and docs/ARCHITECTURE.md. Read detailed specs or ADRs only as needed.
- Treat the repository as durable context; do not depend on previous conversations or assume work has been done.
- Before changing code, identify the active task, its acceptance criteria and relevant architectural constraints.
- At each meaningful checkpoint and before ending a task/session, persist actual progress, remaining work, blockers, tests and the next action. Update canonical docs when their facts change.
- Do not mark an unverified feature DONE. Record failed and unrun tests explicitly.
- Preserve the owner's changes and do not make costly, destructive, external or irreversible changes without authorization.
- Hidden narrative data must be protected by server-side authorization; hiding geometry in the renderer is insufficient.
- Core application workflows must remain usable without integrated AI services.
- Preserve the boundary with the future React tabletop-management integration: the VTT owns spatial/world concerns; do not duplicate the full tabletop rules engine or sheet system. Read docs/specs/TABLETOP_INTEGRATION.md when changing shared-domain contracts.
- Treat subscription usage as constrained: read only relevant files and sections, avoid repeated scans or loading the full brief, use focused tool output and tests, and update documentation incrementally.
- Work on one bounded task or vertical slice at a time. Avoid unnecessary subagents, speculative redesigns, repeated completed work, verbose chat and oversized always-loaded instructions. Preserve necessary testing and security verification.
- Create a compact checkpoint before context resets or model changes; new sessions must resume from repository state, not chat history.
- The original product brief is at docs/PRODUCT_BRIEF.md; read relevant sections if requirements need clarification.
```

Adapt this skeleton to the chosen implementation rather than copying inaccurate paths or invented commands. Do not add actual secrets, credentials, or private content to agent instructions.

### Canonical task tracking

`docs/BACKLOG.md` must cover all planned deliverables, including deferred and out-of-scope ideas from the product brief. Break large features into independently testable tasks with stable IDs (e.g., `VTT-001`). For each task maintain title, status, milestone, priority, dependencies, acceptance criteria, relevant files/specs, and evidence or blocker when appropriate. Keep completed tasks searchable; archive older milestone details to indexed files if the active backlog becomes large.

Allowed statuses:

- `TODO`: planned, not started.
- `IN_PROGRESS`: implementation actively underway; include what remains.
- `BLOCKED`: cannot continue; record cause, prerequisite and next action to unblock.
- `DONE`: acceptance criteria met, implementation and verification evidence recorded.
- `DEFERRED`: intentionally moved to later scope; record rationale and revisit condition.
- `REJECTED`: evaluated and explicitly not pursuing; record rationale and any replacement.

Do not delete or silently drop unfinished requirements. Keep IDs stable when reorganizing or archiving. Do not duplicate the entire backlog in the status file, changelog or chat. Link to task IDs instead.

### Current handoff format

Keep `docs/PROJECT_STATUS.md` short and current (target 60–120 lines, fewer where practical). Replace outdated entries with an accurate current snapshot; move significant history to indexed progress files and the changelog. This is the first detailed context file every new session should read.

Use this template:

```markdown
# Project status

Updated: YYYY-MM-DD HH:mm (timezone)
Current milestone: <name / ID>
Repository state: <branch, last relevant commit if available, uncommitted changes>

## Current product state
<What actually works today. What is still missing or only a prototype.>

## Active work
- Task: <stable ID and goal>
- Status: <status>
- Completed in this task: <concrete changes>
- Remaining: <unfinished steps>
- Relevant files: <paths>

## Recent verified changes
- <task ID, short result, evidence or commit reference>

## Validation
- PASS: <actual commands and outcomes>
- FAIL: <command, useful error and action>
- NOT RUN: <checks not executed and reason>
- BLOCKED: <missing dependency, capability or credential>

## Important decisions and constraints
- <ADR ID or architecture reference; only current constraints needed for resumption>

## Blockers / open questions
- <issue, impact, owner/agent action required>

## Next session
1. <Exact next task ID and actionable first step>
2. <Relevant spec/code paths to read>
3. <Commands or acceptance checks to run>

## Deferred work
<Links to backlog entries; do not restate the entire backlog.>
```

Do not fill unknown fields with invented values. Use `None`, `Not yet available` or `Not run` as appropriate. If interrupted while changing code, record incomplete files, pending migrations, failing tests, temporary workarounds and safe continuation instructions. Never leave the next agent guessing whether an operation was actually performed.

### Session startup protocol

At the beginning of a new session:

1. Read `CLAUDE.md` and `docs/PROJECT_STATUS.md`. If they do not exist, use the bootstrap procedure below.
2. Inspect `git status --short`, current branch and a small relevant recent history, if Git is available. Identify uncommitted owner changes without reverting them.
3. Consult the current milestone and relevant task IDs in the roadmap/backlog. Read the relevant architecture section, spec, ADR and code; search targeted paths/symbols before reading entire files.
4. Reconcile contradictions between docs, code, Git and test evidence. Record factual corrections. Do not treat stale documentation as proof that a feature works. Do not silently change owner-approved requirements.
5. Give the owner a concise pt-BR update: current milestone, active task, blockers if any, and what you will implement now. Then proceed without demanding a restatement of the full project.

If the owner requests a specific task, use that as the priority and update the backlog accordingly. Otherwise, resume the next highest-priority unblocked task recorded in the handoff. Do not repeatedly rebuild the architecture or redo completed tasks unless evidence indicates a defect or a new requirement.

### During a session

- Mark the active task `IN_PROGRESS` before substantial work. Update the task and status file after meaningful changes, completed acceptance checks, consequential decisions, discovered blockers or phase transitions.
- Use ADRs for consequential decisions, changelog for verified changes, and progress notes for concise historical checkpoints. Update architecture/specs when the underlying design changes.
- Persist enough information after each coherent increment that an unexpected context reset or tool interruption causes minimal loss of work. Do not rely only on a final summary in chat.
- Keep working on the active scope while there is a safe, useful next step. If the task grows too large, split it into smaller tracked tasks rather than abandoning it or mislabeling it as complete.
- Avoid parallel agents or broad repository scans unless they provide a concrete benefit. Never let two agents edit overlapping files without coordination. Merge findings into canonical docs, not separate conflicting plans.
- Use bounded tool output, focused searches, targeted diffs, and relevant tests to control token consumption. Do not repeatedly print full files, generated assets, lockfiles or verbose logs into the conversation. Store necessary logs locally when safe, report the useful excerpts and exclude secrets.

### Session shutdown / handoff protocol

Before ending a substantial task, pausing, compacting, or approaching a known context limit:

1. Save all changes and ensure the working tree is in a known state. Inspect relevant diffs and run appropriate checks where feasible.
2. Update canonical task statuses, the current handoff, and any changed specs/ADRs/roadmap. Record actual verification results and failures. Include unfinished work and next steps even if the session accomplished very little.
3. Record local commit references or uncommitted state. Do not commit private secrets or generated caches. Do not push or change shared remote history without permission.
4. Ensure the next task has a stable ID, acceptance criteria, relevant paths, known dependencies and first action.
5. Give a short owner-facing pt-BR summary: what was implemented, what is verified, what remains, what is blocked, and what the next session will do. Confirm which context files you actually updated.

A new session should be recoverable from files alone. If the environment does not permit writing those files, explicitly state the blocker and produce a compact handoff in the response for the owner to save; do not claim persistence that did not happen.

### Token and context management rules

The goal is to reduce repeated input tokens, not to impose an arbitrary limit on useful development. Do not keep a single conversation indefinitely merely to preserve context. Prefer starting fresh after a coherent milestone or when the conversation becomes unwieldy, with the persisted handoff as the bridge. Automatic compaction is also acceptable if supported. Do not claim access to an exact remaining-token counter unless the runtime provides it.

Never load the entire documentation archive by default. Read concise current state first and expand selectively. Keep always-loaded instructions small, keep current records separate from history, and prefer links and task IDs to repeated prose. Use concise status updates rather than pasting code or exhaustive plans into chat when the repository already contains the full artifacts. Avoid excessive analysis, unproductive research, unnecessary repeated verification and overengineering. Perform necessary tests and security checks without cutting corners merely to save tokens.

### Subscription-aware development (Claude Pro and limited usage budgets)

The owner intends to use the Claude Pro subscription rather than assuming unlimited model usage. Treat subscription usage as a constrained resource. Optimize for verified product progress per unit of usage, not the length of analysis or the number of generated files. Context resets and compaction may reduce future input overhead but do not replenish account usage allowances. Do not infer remaining usage, exact quotas, reset schedules or model availability unless the runtime provides reliable information.

- Read only files and sections relevant to the active task. Use targeted searches, symbols, small line ranges and diffs before opening entire large files. Never scan the full repository or re-read the original master prompt routinely.
- Keep `CLAUDE.md` and `PROJECT_STATUS.md` compact. Maintain one canonical source for each fact. Update existing documentation incrementally instead of rewriting the complete roadmap, backlog, architecture or historical logs after each task. Load archived history only for a specific question.
- Keep responses concise and in pt-BR. Prioritize implementation, validation and durable repository changes over repeated explanations. Do not paste code, long logs, generated content or detailed plans into chat when a relevant file already contains them; cite paths and report actionable results.
- Work on one well-defined task at a time, or a tightly coupled group of tasks that forms a functional vertical slice. Set acceptance criteria, avoid scope creep, reuse existing utilities, and stop speculative redesign once sufficient evidence supports a decision. Never redo completed work without a justified bug, failed test, changed requirement or new evidence.
- Avoid unnecessary subagents, parallel agent workflows, redundant tool calls and multi-model reviews. Use them only when their concrete benefit justifies their additional context and usage. Use bounded command output and investigate failures through relevant excerpts rather than replaying full logs.
- Prefer deterministic tools, linters, type checks and focused automated tests to lengthy speculative reasoning. Run broader regression/security suites at meaningful milestones and when changes affect shared contracts or high-risk behavior. Do not weaken verification or skip essential security checks just to save usage.
- Where model/effort selection is supported, reserve high reasoning effort for architecture, rendering, visibility/security, synchronization and difficult debugging. Use moderate or lower effort or a more economical capable model for routine implementation, migrations, documentation and simple tests when appropriate. If model switching is controlled by the owner, recommend it briefly only when there is a meaningful benefit; never claim to have changed models or effort without confirmation.
- Create checkpoints after each validated implementation milestone and during long tasks. Record partial work before starting expensive operations, and when the runtime signals an approaching limit. Keep the current handoff sufficient for a fresh session or another coding agent. Do not depend on a final write after a usage interruption.
- Prefer a fresh session or supported compaction after a coherent checkpoint when context becomes expensive. On resume, verify repository state and read only the relevant task, contracts and code. Avoid automatically loading the original prompt or all historical decisions. Do not restart planning from scratch after a reset.
- If usage runs out or a tool becomes unavailable, preserve the latest safe checkpoint whenever possible and report the limitation truthfully. Never promise background implementation or automatic continuation after the invocation ends.

Do not stop a useful task early solely because the current session is long if a safe checkpoint and further progress are possible. The owner can open a new session and resume from the saved context.

</persistent_project_memory>

<acceptance_scenarios>

Use the following end-to-end scenarios to derive concrete acceptance criteria and automated/manual tests. Add measurable thresholds where supported by experiments.

1. **Interactive interior**: A GM imports or creates a cabinet with hinged doors, an interior shelf and a separate evidence item. The player opens the cabinet and inspects/collects the item; authorized clients agree on state, item location and ownership. Closed or hidden contents are not disclosed to unauthorized clients. Reconnecting preserves the correct state.
2. **Free camera without spoilers**: Two players independently orbit a three-dimensional building, switch floors and use cutaways. The GM reveals one room while another remains secret. Camera manipulation cannot reveal hidden entities or protected clues. Inspect initial snapshots, deltas and asset-access requests to validate this.
3. **Live GM control**: A GM places an NPC and a prop during a session, moves a creature, changes lighting and reveals a region. The intended recipients see the changes without restarting the scene; ordinary players cannot execute GM commands.
4. **External asset pipeline**: Import a valid GLB and versioned manifest without integrated AI. Preview, validate, configure a pivot/interaction, save a prefab, place two independent instances, and reload the saved scene. Invalid schema, unsafe paths, excessive sizes and unresolved dependencies produce useful errors without corrupting existing data.
5. **Editor round trip**: Create two rooms and a second floor, place modular walls, a door and furniture, undo/redo a placement, save, reload, export and reimport. Confirm transforms, floor assignments, prefab references and behavior definitions remain correct.
6. **Concurrent multiplayer**: Two players attempt to collect the same item or change an object simultaneously. Server validation prevents duplicate ownership and stale or unauthorized actions. A disconnected player reconnects to the latest permitted state.
7. **New agent resumption**: Start a fresh session with only repository access and the continuation prompt below. The agent accurately identifies implemented features, verification state, unresolved issues, active task and first next action without requiring the historical conversation.
8. **Tabletop integration readiness**: With a local/mock tabletop adapter, link an external character reference to a scene character, receive an authoritative turn update and issue a typed interaction/check request. Verify stable identity mapping, authorization, expected error/retry behavior and that the 3D VTT remains usable without the real external service. Once access is granted, repeat relevant contract and end-to-end tests against the actual React project. Report mock validation and real integration separately.

</acceptance_scenarios>

<first_session_instructions>

Begin now. In the first session, prioritize a coherent foundation and a small feasibility checkpoint over the volume of generated documentation.

1. Inspect the working directory and determine whether the repository is empty or contains existing work. Preserve existing work. If the filesystem or terminal is unavailable, explain what cannot be executed and still produce the actionable plan.
2. Read this complete brief once. Establish the persistent project-memory structure, including a compact `CLAUDE.md`, current status, roadmap and backlog. Map every requirement R1–R11 to a planned phase or a documented non-goal. Treat R11 as mandatory integration readiness; defer only the actual cross-project implementation until authorized access is available. Preserve a canonical product brief.
3. Produce a critical product assessment and decision-oriented technical architecture with the deliverables above. Record the most important open decisions and risks, including the proposed boundary with the existing React tabletop application. Mark provisional conclusions explicitly. Investigate current technologies only to the depth needed for selection, and create the relevant ADRs.
4. Propose a feasible staged MVP with dependencies and measurable acceptance criteria. Identify the riskiest interaction/visibility/asset-pipeline assumptions. Establish baseline development and testing conventions.
5. Unless the owner explicitly requests planning only, proceed with a safe local risk spike or the first unblocked implementation task after the planning checkpoint. Create runnable code, perform relevant verification, and persist results. Do not scaffold competing full stacks or prematurely provision paid infrastructure.
6. Continue implementing in subsequent increments, maintaining project memory throughout. Use short pt-BR updates in chat while storing detailed technical plans and code in the repository.

The first owner-facing response should cover the product assessment, the proposed direction and important trade-offs, the repository/context files actually created, the first implementation milestone, and any real blockers. If a decision is pending a spike, say so instead of falsely presenting it as settled. Your goal is a working platform, not merely a convincing proposal.

</first_session_instructions>

<continuation_prompts>

The owner can use these short prompts in future Claude sessions. They are written in pt-BR for convenience; obey the language policy above.

**Resume normal development:**

> Leia o CLAUDE.md e o docs/PROJECT_STATUS.md. Consulte o roadmap, o backlog, as decisões e o código relevantes à próxima tarefa. Confira o estado atual do Git e retome a implementação do ponto em que parou, sem depender de conversas anteriores. Atualize os registros do projeto durante o trabalho. Responda em pt-BR.

**Finish a checkpoint before switching sessions:**

> Prepare o projeto para uma nova sessão do Claude. Salve o estado real da implementação, atualize o backlog e o PROJECT_STATUS.md, registre testes executados ou não executados, decisões, bloqueios, pendências e a próxima tarefa com os arquivos relevantes. Não marque nada como concluído sem evidência. Resuma em pt-BR.

**Continue a specific task:**

> Leia o CLAUDE.md, o estado atual do projeto e os documentos relevantes. Priorize a tarefa [ID ou descrição], implemente, valide e atualize os registros persistentes. Responda em pt-BR.

**Review project status without modifying code:**

> Leia o CLAUDE.md, PROJECT_STATUS.md, roadmap e backlog. Compare os registros com o Git e as evidências existentes. Informe em pt-BR o que está pronto, em andamento, pendente, bloqueado e planejado. Não altere o código nesta sessão.

</continuation_prompts>

---

## Method references

- Anthropic, [Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) — clear instructions, structured prompts, long-horizon workflows and persistent state.
- Anthropic, [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works) — repository-aware tools and context management.
- Anthropic, [Claude Code overview](https://code.claude.com/docs/en/overview) — project instructions through `CLAUDE.md` and persistent project context.

These references inform the workflow, not the architecture decisions for the VTT. Verify current engine/tool documentation during implementation.
