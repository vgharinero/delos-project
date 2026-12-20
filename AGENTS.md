# Delos Project — Reglas Obligatorias para Agentes

Antes de diseñar, editar código, modificar esquema o proponer mecánicas, **lee obligatoriamente** el índice del canon en [`docs/canon/00-INDEX.md`](./docs/canon/00-INDEX.md) y los documentos específicos según la tabla de enrutado siguiente.

## Tabla de Enrutado Obligatoria

| Tipo de tarea / dominio | Leer antes de actuar |
| --- | --- |
| Visión, monetización, reglas globales, white-label vs servidor oficial | `docs/canon/00-INDEX.md`, `docs/canon/01-VISION-AND-PILLARS.md` |
| Economía, recursos, `Workers`/`Joy`/`Faith`, `Ambrosia`, `Relics`, 4 Eras, Dioses Mayores y Menores | `docs/canon/00-INDEX.md`, `docs/canon/02-ECONOMY-GODS-AND-ERAS.md` |
| 14 Edificios core, cola de obras, Ciencia (`ACADEMY`), Devoción (`TEMPLE`) | `docs/canon/00-INDEX.md`, `docs/canon/03-BUILDINGS-AND-TECH-TREE.md`, `docs/canon/02-ECONOMY-GODS-AND-ERAS.md` |
| Unidades, Héroes, Míticos, Flotas, Defensas, Doctrinas, Combate, Espionaje, Tregua Nocturna | `docs/canon/00-INDEX.md`, `docs/canon/04-MILITARY-AND-COMBAT.md`, `docs/canon/05-MAP-AND-WORLD.md` |
| Mapa hexagonal, Coordenadas `Reino:Isla:(q,r)`, Reinos, Colonización, POIs, Santuarios y Bastiones | `docs/canon/00-INDEX.md`, `docs/canon/05-MAP-AND-WORLD.md`, `docs/canon/02-ECONOMY-GODS-AND-ERAS.md` |
| Alianzas, Markdown sanitizado, SAC, Mercado, Anti-Pushing, Foro, Titanes Mundiales | `docs/canon/00-INDEX.md`, `docs/canon/06-SOCIAL-ALLIANCES-AND-FORUM.md`, `docs/canon/04-MILITARY-AND-COMBAT.md` |
| Base de datos, Drizzle, Registros Data-Driven, Pipeline de Modificadores, Universe Packs, Motor *zero-cron* | `docs/canon/00-INDEX.md`, `docs/canon/07-EXTENSIBILITY-AND-ENGINE.md` |
| Pantallas, `GameShell`, `NavRail`, `QueueDock`, Modales, Drawers, Design System, i18n EN/ES | `docs/canon/00-INDEX.md`, `docs/canon/08-UI-SCREENS-AND-DIRECTION.md` |

## Las 10 Leyes de Hierro (Inviolables)

1. **Zero-Cron Determinista:** toda simulación se evalúa perezosamente por timestamps UTC y PRNG con semilla (`alea`). Prohibido exigir workers, cron jobs externos o Redis para funcionar.
2. **Paridad Dual DB (`pglite` + `pg`):** todo esquema, migración y consulta Drizzle debe funcionar idénticamente en `@electric-sql/pglite` y en `pg` PostgreSQL.
3. **Cero Pay-to-Win:** `ambrosia` es solo prestigio, cosméticos y QoL no competitivo. Jamás compra recursos, acelera colas/flotas ni otorga ventajas de combate. `faith`, recursos físicos y `relics` son 100% in-game.
4. **Polis Personales Inconquistables:** capitales y colonias jamás cambian de dueño ni se borran; el PvP territorial se disputa en `SACRED_SHRINE` y `REALM_BASTION`.
5. **Motor White-Label:** prohibido hardcodear en el repositorio nombre, lore, branding o tasas del servidor oficial del autor; todo vive en `server_config` y Perfiles de Instancia / Universe Packs.
6. **Extensibilidad Data-Driven:** toda entidad extensible nueva usa IDs `text` validados con Zod contra Registros declarativos y bonos vía Pipeline de Modificadores. Prohibido añadir nuevos `pgEnum` rígidos o dispersar `if (god === ...)` en la lógica.
7. **Server-Authoritative y Motor Puro:** toda regla y fórmula vive en funciones puras dentro de `src/lib/game/` testeadas con Vitest; el cliente solo interpola y renderiza. Las mutaciones de recursos/colas/envíos son atómicas.
8. **Bilingüe Obligatorio (EN/ES):** todo texto visible va simultáneamente a `messages/en.json` y `messages/es.json` vía `next-intl`; cero strings hardcodeados en JSX/TSX.
9. **Coherencia UI:** reutilizar `src/components/ds/` y mantener la dirección visual clásica sobria (obsidiana, oro antiguo, alabastro, minerales desaturados; cero monospace, cero neón/sci-fi). El Design System está vivo y evoluciona sobre esos principios.
10. **Verificación obligatoria:** todo cambio de código debe pasar `pnpm typecheck`, `pnpm lint` y `pnpm test`.

---

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
