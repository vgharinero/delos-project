# 08 — Arquitectura de Pantallas, Modales y Dirección UI

> **Nota explícita de madurez:** El Design System ([design-system.css](file:///home/vgharinero/Code/vgharinero/delos-project/src/styles/design-system.css) y `src/components/ds/`) está en **evolución activa**. Este documento **NO** congela detalles finos de píxeles ni layout definitivo; su función es blindar la **arquitectura de información (qué pantallas, menús y modales existen)** y los **principios direccionales** para que ningún agente rompa la coherencia ni olvide vistas críticas.

---

## 1. Principios Visuales Direccionales (Guía Viva)

1. **Estética clásica griega sobria:** paleta obsidiana/pizarra del Egeo, oro antiguo/bronce, alabastro cálido (evitar `#fff` puro) y acentos minerales desaturados. **Prohibido** el aspecto neón, *cyberpunk* o SaaS genérico de Tailwind.
2. **Tipografía sin monospace:** `Cormorant Garamond` para display/títulos y `Manrope` con `tabular-nums lining-nums` para UI, etiquetas y contadores numéricos.
3. **Arte pictórico integrado:** las ilustraciones se funden en la superficie (`.ds-art-*` / feathering), nunca pegadas como cajas duras recortadas.
4. **Reutilización de `src/components/ds/`:** construir nuevas vistas con las primitivas existentes (`Surface`, `Button`, `Badge`, `Gauge`, `Tabs`, etc.) y registrar nuevos componentes compartidos en `/design-system`.
5. **Bilingüismo EN/ES y Mobile-Ready:** todo texto sale de `messages/en.json` y `messages/es.json` (pendiente limpiar las etiquetas temporales en español en [GameShell.tsx](file:///home/vgharinero/Code/vgharinero/delos-project/src/components/GameShell.tsx)); áreas táctiles mínimas de `44×44 px` en móvil.

---

## 2. Anatomía del `GameShell`

Referencia actual: [GameShell.tsx](file:///home/vgharinero/Code/vgharinero/delos-project/src/components/GameShell.tsx).

- **Columna Izquierda (`NavRail`):**
  - `PlayerIdentityBadge` (retrato, Dios Mayor, rango, puntos, `ambrosia` — abre `LeaderboardProfileModal` / `AmbrosiaWardrobeModal`).
  - `PolisCrestButton` (polis activa + atajo **`Tab`** que abre el Astrolabio `RadialPolisMenu`).
  - **7 enlaces principales de navegación** (ver sección 3).
  - Pie fijo: reloj UTC del servidor, indicador de estado de Tregua Nocturna (`OFF` / `Tregua` / `Bono`), acceso a `/admin` (solo `ADMIN`), selector `EN/ES` y logout.
- **Cabecera Superior (`TopEconomyBar`):** 4 recursos físicos (`wood`, `stone`, `grain`, `gold`) con capacidad/tasa/desglose + `Workers`, `Joy` y `Faith` + badge de Era de la polis.
- **Área Central (`<main>`):** la pantalla activa.
- **Base Persistente (`QueueDock` — 4 canales):**
  1. **`Obras`** (edificios / ascenso de Era).
  2. **`Saber y Fe`** (Ciencia en `ACADEMY` + Devoción en `TEMPLE`).
  3. **`Ejército`** (reclutamiento terrestre, héroes, míticos y defensas).
  4. **`Flota`** (astillero + expediciones/convoyes activos más cercanos).

---

## 3. Inventario de Pantallas Principales (7 Vistas en `NavRail`)

| # | Ruta | Sección (`NavRail`) | Contenido y sub-pestañas canónicas | Estado |
| --- | --- | --- | --- | --- |
| 1 | **`/game/buildings`** | **Polis y Obras** | Los **14 edificios** agrupados por categoría (Cívicos, Recursos, Saber/Fe, Militar), barra/botón de **Ascenso de Era** (`AGORA`), selector de **Postura/Doctrina Defensiva** de la polis. | `[Implementado — Milestone 1]` (10 edificios; ampliar a 14 + Era + Doctrina) |
| 2 | **`/game/research`** | **Saber y Fe** | 2 pestañas: **(a) Academia / Ciencia** (árbol de 3 ramas a nivel Imperio) y **(b) Templo / Devoción** (árbol de Fe, vista de **Panteón: Dios Mayor + 3 Menores**, lanzamiento de **Poderes Divinos**). | `[Canon Objetivo]` |
| 3 | **`/game/military`** | **Ejército y Flota** | Sub-pestañas: **Cuartel** (humanos/asedio/héroes), **Templo Mítico**, **Astillero** (flota), **Muralla/Defensas**, **Movimientos Activos** (marchas, flotas, *fleet-saving* y retornos), **Simulador aproximado**. | `[Canon Objetivo]` |
| 4 | **`/game/map`** | **Mapa Mundial** | `HexMapCanvas` de alta densidad: selector de los 6 Reinos, **islas con etiqueta e ID (`Reino:Isla`)**, coordenadas `Reino:Isla:(q,r)`, **flotas/marchas en tránsito**, capa de **Oráculo de Vigilancia**, filtros (POIs, Santuarios, Bastiones, Titán, Alianza) y `HexInspectorDrawer`. | `[Parcial]` (`HexMapCanvas` existe; faltan capas vivas y drawer completo) |
| 5 | **`/game/market`** | **Mercado** | Ofertas P2P (bandas anti-pushing), envíos entre polis propias, **Mercader NPC** de emergencia, historial/convoyes en ruta. | `[Canon Objetivo]` |
| 6 | **`/game/alliance`** | **Alianza** | Portada pública en **Markdown sanitizado**, miembros y rangos, diplomacia (`ALLY`/`NAP`/`WAR`), **Santuarios y Bastiones** controlados, coordinación **SAC** y tesorería. | `[Canon Objetivo]` |
| 7 | **`/game/forum`** | **Foro y Crónicas** | Categorías globales + tablón privado de alianza, **Salón de Batallas** con embeds `[[report:ID]]`, links `[[coord:...]]`, archivo de reportes y moderación. | `[Canon Objetivo]` |

### Rutas Auxiliares / Meta

| Ruta | Propósito | Estado |
| --- | --- | --- |
| **`/install`** | Asistente inicial white-label estilo XG Proyect (nombre, semilla, vista previa hex, velocidades, tamaño mapa, Tregua Nocturna `OFF`/Bono/Estricto, cuenta Fundador). | `[Implementado — Milestone 1]` |
| **`/admin`** | Consola Archon: ajustes en vivo, presets de velocidad, gestión de POIs/Titanes, moderación y perfiles. | `[Implementado — Milestone 1]` (ampliar con herramientas nuevas) |
| **`/login`**, **`/signup`** | Acceso y registro con elección de **Dios Mayor** (permanente). | `[Implementado — Milestone 1]` |
| **`/design-system`** | Catálogo vivo de tokens y primitivas de `src/components/ds/`. | `[Implementado — Milestone 1]` |

---

## 4. Inventario de Modales y Drawers Canónicos (9 Overlays)

| # | Overlay | Disparador principal | Qué muestra y qué permite hacer |
| --- | --- | --- | --- |
| 1 | **`RadialPolisMenu`** *(Astrolabio)* | `PolisCrestButton` o tecla `Tab` | Selector radial de polis (estado, alertas, Reino, coordenadas, Era). `[Implementado — Milestone 1]` |
| 2 | **`EraAscensionModal`** | Botón de ascenso en `AGORA` / `/game/buildings` | Comparativa de Era actual → siguiente, requisitos, desbloqueos y **elección obligatoria 1 de 2 Dioses Menores** (la 1.ª vez por Era II–IV). |
| 3 | **`DispatchExpeditionModal`** | Desde `HexInspectorDrawer` o `/game/military` | Misión (atacar, saquear, espiar, colonizar, reforzar, SAC, explorar ruinas, Titán), unidades/transportes/escolta, **Doctrina Táctica**, previsión de ruta (tierra/mar), bioma, tiempo y consumo de `grain`. |
| 4 | **`CombatReportModal`** | Notificación, `/game/military` o embed de Foro | **Fase Naval → Fase Terrestre**, resumen por rondas, doctrinas reveladas, terreno, defensas reconstruidas, botín y botón **«Publicar en Foro»**. |
| 5 | **`EspionageReportModal`** | Notificación o capa de Oráculo en Mapa | Recursos, guarnición, defensas, Doctrina (si nivel de `Espionaje` es suficiente) o **traza de flotas en tránsito** detectadas por el `Oráculo`. |
| 6 | **`DivinePowerModal`** | Desde `/game/research` (Templo) o `HexInspectorDrawer` | Selección de objetivo (polis, flota, POI o Santuario), coste de `faith`, cooldown y efecto exacto antes de invocar. |
| 7 | **`HexInspectorDrawer`** | Clic en cualquier hex en `/game/map` | Panel lateral contextual para **Polis**, **POI PvE**, **`SACRED_SHRINE`**, **`REALM_BASTION`**, **Titán Mundial** o **Flota en movimiento** (con acciones directas: espiar, atacar, colonizar, reforzar, comerciar). |
| 8 | **`LeaderboardProfileModal`** | `PlayerIdentityBadge` / enlace de ranking | Clasificación global (puntos, militar, economía, gloria, alianzas) y ficha de jugador (Panteón de 1 Dios Mayor + 3 Menores, logros, botón mensaje/alianza). |
| 9 | **`AmbrosiaWardrobeModal`** | Clic en badge de `ambrosia` | Prestigio y cosméticos (skins de polis/isla, marcos, títulos, estandartes, temas) y QoL no competitivo. **Cero ítems con ventaja de juego.** |

---

## 5. Mapa de Navegación (Pantallas ↔ Modales)

```mermaid
flowchart TD
  SHELL["GameShell (NavRail + TopEconomyBar + QueueDock)"] --> ASTRO["RadialPolisMenu (Tab)"]
  SHELL --> PROF["LeaderboardProfileModal"]
  SHELL --> WARD["AmbrosiaWardrobeModal"]

  SHELL --> P1["/game/buildings (Polis y Obras)"]
  SHELL --> P2["/game/research (Saber y Fe)"]
  SHELL --> P3["/game/military (Ejercito y Flota)"]
  SHELL --> P4["/game/map (Mapa Mundial)"]
  SHELL --> P5["/game/market (Mercado)"]
  SHELL --> P6["/game/alliance (Alianza)"]
  SHELL --> P7["/game/forum (Foro y Cronicas)"]

  P1 --> ERA["EraAscensionModal (1 de 2 Dioses Menores)"]
  P2 --> DIV["DivinePowerModal"]
  P4 --> HEX["HexInspectorDrawer"]
  HEX --> DIV
  HEX --> DISP["DispatchExpeditionModal"]
  P3 --> DISP
  P3 --> CMB["CombatReportModal"]
  P3 --> ESP["EspionageReportModal"]
  HEX --> ESP
  CMB -. "Publicar en Foro" .-> P7
  P7 -. "Click coord" .-> P4
```
