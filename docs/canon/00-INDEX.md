# Delos Project — Índice del Canon y Enrutado para Agentes

> **Autoridad documental:** Esta carpeta (`docs/canon/`) es la **fuente única de verdad** para la jugabilidad, las reglas duras, la extensibilidad, la arquitectura técnica y la dirección de pantallas de **Delos Project**.
> Ningún agente humano o de IA debe inventar mecánicas, cambiar invariantes ni redefinir flujos sin consultar primero el documento correspondiente aquí listado y sin aprobación explícita del autor del proyecto.

---

## Convención de Estado

En todos los documentos de este canon se usan dos etiquetas explícitas:

- **`[Implementado — Milestone 1]`**: ya existe en el código actual de `delos-project`.
- **`[Canon Objetivo]`**: regla aprobada que define hacia dónde debe evolucionar el código; no debe contradecirse en nuevos desarrollos.

---

## Tabla de Enrutado por Área (Lectura Obligatoria)

Antes de diseñar, modificar código o proponer un PR en un dominio concreto, **lee obligatoriamente** los ficheros indicados:

| Tipo de tarea / dominio | Ficheros de lectura obligatoria |
| --- | --- |
| **Visión general, monetización, reglas globales o servidor oficial vs clones** | `00-INDEX.md`, `01-VISION-AND-PILLARS.md` |
| **Economía, recursos, Workers/Joy/Faith, Ambrosía, Reliquias, Eras, Dioses Mayores y Menores** | `00-INDEX.md`, `02-ECONOMY-GODS-AND-ERAS.md` |
| **Edificios (14 core), Cola de obras, Academia (Ciencia) y Templo (Devoción)** | `00-INDEX.md`, `03-BUILDINGS-AND-TECH-TREE.md`, `02-ECONOMY-GODS-AND-ERAS.md` |
| **Unidades, Héroes, Míticos, Flotas, Defensas, Doctrinas, Combate, Espionaje, Tregua Nocturna** | `00-INDEX.md`, `04-MILITARY-AND-COMBAT.md`, `05-MAP-AND-WORLD.md` |
| **Mapa hexagonal, Coordenadas, Islas, Reinos, Colonización, POIs, Santuarios y Bastiones** | `00-INDEX.md`, `05-MAP-AND-WORLD.md`, `02-ECONOMY-GODS-AND-ERAS.md` |
| **Alianzas, Markdown, SAC, Mercado, Anti-Pushing, Foro, Embeds y Titanes Mundiales** | `00-INDEX.md`, `06-SOCIAL-ALLIANCES-AND-FORUM.md`, `04-MILITARY-AND-COMBAT.md` |
| **Base de datos, Esquema Drizzle, Registros Data-Driven, Pipeline de Modificadores, Universe Packs, Motor *zero-cron*** | `00-INDEX.md`, `07-EXTENSIBILITY-AND-ENGINE.md` |
| **Pantallas, Navegación (`NavRail`), `QueueDock`, Modales, Drawers, Design System, i18n EN/ES** | `00-INDEX.md`, `08-UI-SCREENS-AND-DIRECTION.md` |

---

## Documentos del Canon

1. [01-VISION-AND-PILLARS.md](./01-VISION-AND-PILLARS.md) — Identidad, separación motor white-label vs servidor oficial, universo continuo vs temporada, modelo territorial inconquistable, bucle de 5 minutos y ley anti-pay-to-win.
2. [02-ECONOMY-GODS-AND-ERAS.md](./02-ECONOMY-GODS-AND-ERAS.md) — Recursos, `Workers`/`Joy`/`Faith`, `Ambrosia` vs `Relics`, 4 Eras por polis, 6 Dioses Mayores permanentes y panteón compartido de 12 Dioses Menores (emparejamiento 2-a-2).
3. [03-BUILDINGS-AND-TECH-TREE.md](./03-BUILDINGS-AND-TECH-TREE.md) — Los 14 edificios core, migración desde los 10 actuales y doble árbol de progreso: Ciencia (`ACADEMY`) y Devoción (`TEMPLE`).
4. [04-MILITARY-AND-COMBAT.md](./04-MILITARY-AND-COMBAT.md) — 4 familias de unidades + defensas fijas, triángulo táctico, combate en 2 fases (Naval → Terrestre), biomas, Doctrinas Tácticas ocultas, movimiento/intercepción *zero-cron*, Oráculo, fleet-saving y Tregua Nocturna.
5. [05-MAP-AND-WORLD.md](./05-MAP-AND-WORLD.md) — Progresión Isla → Archipiélago → Otros Reinos, coordenadas `Reino:Isla:(q,r)`, los 6 reinos, POIs PvE, `SACRED_SHRINE`, `REALM_BASTION`, Titanes y reglas de colonización.
6. [06-SOCIAL-ALLIANCES-AND-FORUM.md](./06-SOCIAL-ALLIANCES-AND-FORUM.md) — Alianzas con Markdown sanitizado, SAC, diplomacia, Mercado P2P con anti-pushing, Foro con embeds de reportes y coordenadas, Titanes Mundiales y gancho de Temporadas.
7. [07-EXTENSIBILITY-AND-ENGINE.md](./07-EXTENSIBILITY-AND-ENGINE.md) — Arquitectura extensible Nivel 2 (Registros declarativos + Universe Packs + IDs `text`/Zod + Pipeline de Modificadores) e invariantes técnicas (*zero-cron*, dual DB, server-authoritative, transacciones atómicas, i18n).
8. [08-UI-SCREENS-AND-DIRECTION.md](./08-UI-SCREENS-AND-DIRECTION.md) — Principios visuales direccionales (vivos, sin sobre-congelar el Design System), anatomía de `GameShell`, inventario de las 7 pantallas principales, rutas auxiliares y 9 modales/drawers canónicos.

---

## Resumen de las 10 Leyes de Hierro

Cualquier cambio que viole una de estas reglas es **inválido por defecto**:

1. **Zero-Cron Determinista:** toda simulación de recursos, colas, flotas, POIs y eventos se evalúa de forma perezosa por timestamps UTC y PRNG con semilla. Prohibido exigir workers, cron jobs externos o Redis para funcionar (\$0/mes viable).
2. **Paridad Dual DB (`pglite` + `pg`):** toda consulta, migración y transacción Drizzle debe ejecutarse igual en `@electric-sql/pglite` (local zero-config) y en `pg` PostgreSQL (Docker/Neon/Supabase).
3. **Cero Pay-to-Win (Separación `ambrosia` / poder):** la `ambrosia` es solo para prestigio, cosméticos y QoL no competitivo. Jamás compra recursos, acelera colas/flotas ni otorga ventajas de combate. `faith`, recursos físicos y `relics` son 100% in-game.
4. **Polis Personales Inconquistables:** la capital y las colonias de los jugadores jamás cambian de dueño ni se borran. El PvP territorial se disputa en `SACRED_SHRINE` y `REALM_BASTION`.
5. **Motor White-Label (Open-Source ≠ Servidor Oficial):** el repositorio no hardcodea nombre, lore, branding ni tasas del servidor oficial del autor. Toda identidad de instancia reside en `server_config` y Perfiles de Instancia / Universe Packs.
6. **Extensibilidad Data-Driven:** toda entidad extensible nueva usa IDs `text` validados por Zod contra registros declarativos y calcula bonos a través del Pipeline de Modificadores. Prohibido expandir `pgEnum` rígidos o dispersar `if (god === ...)` en la lógica.
7. **Server-Authoritative y Motor Puro:** todas las reglas, costes, tiempos y combates viven en funciones puras en `src/lib/game/` cubiertas con Vitest. Las mutaciones críticas usan transacciones atómicas. El cliente solo interpola y renderiza.
8. **Bilingüe Obligatorio (EN/ES):** todo texto visible para el usuario se añade simultáneamente en `messages/en.json` y `messages/es.json` vía `next-intl`. Prohibido hardcodear prosa UI.
9. **Coherencia Visual en `src/components/ds/`:** reutilizar primitivas del Design System y mantener la estética clásica sobria (obsidiana, oro antiguo, alabastro, minerales desaturados; cero monospace, cero neón/sci-fi).
10. **Verificación antes de entregar:** todo cambio de código debe pasar `pnpm typecheck`, `pnpm lint` y `pnpm test`.

---

## Mapa de Estado Actual (Milestone 1) vs Canon Objetivo

| Dominio | Fichero actual | Estado hoy (`[Implementado — Milestone 1]`) | Brecha hacia `[Canon Objetivo]` |
| --- | --- | --- | --- |
| **Esquema DB** | [schema.ts](file:///home/vgharinero/Code/vgharinero/delos-project/src/db/schema.ts) | `server_config`, `users`, `sessions`, `polises`, `buildings`, `building_queues`, `world_pois`; usa `pgEnum` | Migrar enums extensibles a `text` + Zod; añadir `tech`, `devotions`, `minor_gods`, `relics`, `units`, `defenses`, `expeditions`, `reports`, `alliances`, `market_offers`, `forum_*`, `titans` |
| **Catálogo / Constantes** | [constants.ts](file:///home/vgharinero/Code/vgharinero/delos-project/src/lib/game/constants.ts) | 6 Dioses Mayores, 6 Reinos, 10 edificios, presets de velocidad, recompensas POI | Convertir a Registros declarativos; añadir `HOUSING`, `ACADEMY`, `MARKET`, `WALL`, 12 Dioses Menores, 4 Eras, árboles de Ciencia/Devoción, unidades, defensas y doctrinas |
| **Motor económico** | [engine.ts](file:///home/vgharinero/Code/vgharinero/delos-project/src/lib/game/engine.ts) | Fórmulas puras con `Workers`/`Joy`/`Faith`, fracciones sub-enteras y `costFactor` | Introducir Pipeline Componible de Modificadores; mover techo de población hacia `HOUSING`; añadir `%` anti-saqueo en `WAREHOUSE` |
| **Sincronización perezosa** | [sync.ts](file:///home/vgharinero/Code/vgharinero/delos-project/src/lib/game/sync.ts) | Evalúa cola de edificios y recursos por timestamp UTC | Extender para resolver investigaciones, devociones, reclutamiento, expediciones, intercepciones, ofertas de mercado y Titanes |
| **Generador de mapa** | [map-generator.ts](file:///home/vgharinero/Code/vgharinero/delos-project/src/lib/game/map-generator.ts) | Rejilla `24×18` determinista (`alea` + `simplex-noise`), 7 biomas, 4 tipos de POI | Añadir clustering determinista de IDs/nombres de isla, coordenadas `Reino:Isla:(q,r)`, tamaños configurables y generación de `SACRED_SHRINE`/`REALM_BASTION` |
| **Shell y navegación UI** | [GameShell.tsx](file:///home/vgharinero/Code/vgharinero/delos-project/src/components/GameShell.tsx) | `NavRail` (5 ítems + enlaces parciales), `TopEconomyBar`, `QueueDock` (4 canales), `RadialPolisMenu`; algunos textos en ES hardcodeados | Expandir `NavRail` a las 7 pantallas canónicas, externalizar strings a `messages/*.json`, construir rutas y los 9 modales/drawers |
| **Design System** | [design-system.css](file:///home/vgharinero/Code/vgharinero/delos-project/src/styles/design-system.css) | Tokens `--ds-*`, tipografías `Cormorant Garamond` + `Manrope` tabular-nums, bordes 3-tier | Guía viva en evolución; ampliar componentes sin romper sobriedad ni contraste |

---

## Glosario Canónico (ES / EN)

| Español | Inglés / ID Técnico | Definición corta |
| --- | --- | --- |
| **Polis** | `Polis` (`polises`) | Ciudad-estado del jugador (Capital o Colonia). Inconquistable. |
| **Reino** | `Realm` (`realm`) | Uno de los 6 planos/sectores del mundo (`OLYMPUS`, `ATLANTIS`, `TARTARUS`, `SKY`, `ELYSIAN_FIELDS`, `GARDEN_OF_HESPERIDES`). |
| **Isla** | `Island` | Agrupación conexa de hexágonos de tierra con ID y nombre determinista dentro de un Reino. |
| **Era** | `Era` (`I–IV`) | Fase física de desarrollo de una polis: Arcaica, Clásica, Heroica y Mítica. |
| **Dios Mayor** | `Major God` (`majorGod`) | Patrón elegido al registrarse; permanente en v1. |
| **Dios Menor** | `Minor God` (`minorGod`) | Uno de los 12 dioses compartidos; el jugador elige 1 de 2 por cuenta al alcanzar Eras II, III y IV. |
| **Trabajadores / Población** | `Workers` | Capacidad laboral y de reclutamiento de una polis, limitada por `HOUSING`, `AGORA` y apoyo de `GRAIN_FARM`. |
| **Alegría** | `Joy` | Índice cívico que multiplica la producción física (`-30%` a `+20%`). |
| **Fe** | `Faith` (`faith`) | Recurso espiritual por polis para Devoción, Unidades Míticas y Poderes Divinos. Nunca comprable. |
| **Ambrosía** | `Ambrosia` (`ambrosia`) | Moneda de cuenta para prestigio, cosméticos y QoL no competitivo. Ganable in-game; jamás P2W. |
| **Reliquias** | `Relics` (`relics`) | Fragmentos míticos 100% in-game obtenidos en PvE/Santuarios/Titanes para Héroes y ritos. |
| **Santuario Sagrado** | `SACRED_SHRINE` | Punto territorial conquistable en el mapa (3–5 por reino) que otorga Fe y bonos regionales. |
| **Bastión de Reino** | `REALM_BASTION` | Fortaleza central disputada por alianzas (1 por reino) mediante SAC. |
| **Doctrina Táctica** | `Tactical Doctrine` | Postura secreta de combate (ataque o defensa) oculta sin espionaje alto. |
| **Oráculo / Faro de Vigilancia** | `Watchtower Oracle` | Capacidad que revela flotas en tránsito en un radio de hexágonos (equivalente mítico al *Sensor Phalanx*). |
| **SAC** | `ACS` (Ataque/Defensa Conjunta) | Expediciones coordinadas entre miembros de una alianza. |
| **Universe Pack** | `Universe Pack` | Paquete declarativo (TS/JSON) que añade o modifica contenido/reglas sin tocar el motor core. |
