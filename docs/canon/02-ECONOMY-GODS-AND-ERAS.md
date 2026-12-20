# 02 — Economía, Recursos, Eras y Panteón Divino

> Estado general: 4 recursos físicos + `faith` + `Workers`/`Joy` + 6 Dioses Mayores **`[Implementado — Milestone 1]`**; `HOUSING` como techo principal de población, `%` protegido en `WAREHOUSE`, `relics`, 4 Eras por polis y Panteón de 12 Dioses Menores **`[Canon Objetivo]`**.

---

## 1. Recursos y Restricciones Cívicas

### 1.1 Recursos por Polis

| ID | Nombre ES / EN | Fuente principal | Almacenamiento / Protección |
| --- | --- | --- | --- |
| `wood` | Madera / Wood | `LUMBER_MILL` | `WAREHOUSE` (+ fracción protegida anti-saqueo) |
| `stone` | Piedra / Stone | `STONE_QUARRY` | `WAREHOUSE` (+ fracción protegida anti-saqueo) |
| `grain` | Grano / Grain | `GRAIN_FARM` | `WAREHOUSE` (+ fracción protegida anti-saqueo; sostiene tropas/marchas) |
| `gold` | Oro / Gold | `GOLD_MINE` | `WAREHOUSE` (+ fracción protegida anti-saqueo) |
| `faith` | Fe / Faith | `TEMPLE` + `SACRED_SHRINE` | Capacidad de `TEMPLE` (no saqueable) |

- **Protección anti-saqueo en `WAREHOUSE` (`[Canon Objetivo]`):** un porcentaje fijo de la capacidad de cada `WAREHOUSE` (base recomendada: **15–20%**) es intocable por saqueadores. No existe un edificio separado de "Bóveda" para mantener limpio el catálogo de 14 edificios.
- **Fracciones sub-enteras (`[Implementado — Milestone 1]`):** el motor guarda `<recurso>_fraction` para no perder producción en evaluaciones perezosas frecuentes.

### 1.2 Recursos por Cuenta (Imperio)

| ID | Nombre ES / EN | Origen | Uso |
| --- | --- | --- | --- |
| `ambrosia` | Ambrosía / Ambrosia | POIs, Santuarios, logros, Titanes (y apoyo cosmético opcional en servidor oficial) | Exclusivamente prestigio, cosméticos y QoL no competitivo (ver [01-VISION-AND-PILLARS.md](./01-VISION-AND-PILLARS.md)) |
| `relics` | Reliquias / Relics | 100% in-game: `MONSTER_LAIR`, `ANCIENT_RUINS`, `SACRED_SHRINE`, Titanes | Héroes, mejoras míticas y ritos especiales; jamás monetizable |

### 1.3 Restricciones Cívicas por Polis (`Workers` y `Joy`)

- **`Workers` (Población / Mano de Obra):**
  - `[Implementado — Milestone 1]`: el techo actual se calcula con `AGORA`, `GRAIN_FARM` y bonus de Dios Mayor.
  - `[Canon Objetivo]`: el techo principal de población pasa a estar definido por **`HOUSING` (Viviendas)** (estilo Casas de *Age of Mythology*), más base de `AGORA`, sustento de `GRAIN_FARM` y modificadores de Dios/Reino/Tech. Si la demanda de edificios y tropas supera el máximo disponible, la eficiencia productiva cae (suelo `35%`).
- **`Joy` (Alegría cívica):**
  - Alimentada por `AMPHITHEATER`, `GRAIN_FARM` y bonos de Dios/Panteón; tensionada por `GOLD_MINE` y crecimiento urbano.
  - Multiplica la producción física entre **`-30%` (`0.70×`) y `+20%` (`1.20×`)** (neutral en torno a 12). No afecta a la generación de `faith`.

---

## 2. Sistema de 4 Eras por Polis (`[Canon Objetivo]`)

Cada **polis** progresa físicamente por 4 Eras a través de su **`AGORA`** (Centro Urbano). Las nuevas colonias nacen siempre en **Era I — Arcaica** y crecen con su propia infraestructura.

```mermaid
flowchart LR
  E1["Era I: Arcaica (Isla natal)"] --> E2["Era II: Clasica (Archipielago)"]
  E2 --> E3["Era III: Heroica (Otros Reinos)"]
  E3 --> E4["Era IV: Mitica (Titanes y Ritos)"]

  E2 -. "1a vez en cuenta" .-> M2["Elige Dios Menor (1 de 2)"]
  E3 -. "1a vez en cuenta" .-> M3["Elige Dios Menor (1 de 2)"]
  E4 -. "1a vez en cuenta" .-> M4["Elige Dios Menor (1 de 2)"]
```

| Era | Desbloqueos físicos y de juego en la polis | Requisito guía | Hito de Cuenta (1.ª vez) |
| --- | --- | --- | --- |
| **I — Arcaica** | `AGORA`, `HOUSING`, `WAREHOUSE`, `LUMBER_MILL`, `STONE_QUARRY`, `GRAIN_FARM`, `GOLD_MINE`, `BARRACKS` inicial; incursiones terrestres dentro de tu isla natal. | Estado inicial | Solo **Dios Mayor** |
| **II — Clásica** | `SHIPYARD` (acceso marítimo al archipiélago de tu reino), `MARKET`, `AMPHITHEATER`, `WALL`, `ACADEMY` y `TEMPLE` plenos; tropas profesionales. | `AGORA` nivel bajo-medio + recursos | **1.ª elección de Dios Menor** (1 de 2) |
| **III — Heroica** | **Cruce entre Reinos** (junto al Rito en `TEMPLE`), Héroes, Unidades Míticas de Era III, Asedio, disputa de `REALM_BASTION`. | `AGORA` + `ACADEMY` + `TEMPLE` + recursos | **2.ª elección de Dios Menor** (1 de 2) |
| **IV — Mítica** | Unidades Míticas supremas, Grandes Ritos de Alianza, expediciones completas contra Titanes Mundiales. | `AGORA` alto + `ACADEMY`/`TEMPLE` altos + recursos | **3.ª elección de Dios Menor** (1 de 2) |

---

## 3. Los 6 Dioses Mayores (Patrón Permanente de Cuenta)

- Elegido al registrarse. **Es permanente en v1** (no existe cambio de Dios Mayor).
- Define: reino natal de la capital, perfil pasivo económico/militar, 1 Poder Divino Mayor, 1 Unidad Mítica insignia de Dios Mayor y las parejas de Dioses Menores disponibles en Eras II–IV.
- **Sin "Culto Local" redundante:** cuando fundas una colonia en el reino de otro dios, NO recibes un segundo dios menor ni penalización por "ira divina". Obtienes las **ventajas naturales de terreno/recursos de ese Reino** y acceso directo a sus Santuarios y Monstruos.

| Dios Mayor | Reino Natal | Rol estratégico (`[Implementado — Milestone 1]` en stats base) | Foco de Poder / Identidad (`[Canon Objetivo]`) |
| --- | --- | --- | --- |
| **`ZEUS`** | `OLYMPUS` | Ofensiva equilibrada, oro (`+15%`), obra (`-10%`), flota (`+10%`), fe (`+15%`) | Liderazgo heroico, infantería de élite y rayos ofensivos |
| **`POSEIDON`** | `ATLANTIS` | Dominio naval (`+30%` flota), madera (`+15%`), grano (`+10%`), `workers` (`+4`) | Control marítimo, comercio rápido y bestias marinas |
| **`HADES`** | `TARTARUS` | Economía minera pesada: oro (`+25%`), piedra (`+15%`), `workers` (`+6`), almacén (`+10%`), `joy` (`-1`) | Defensa pétrea, botín de batalla y desgaste |
| **`HERA`** | `SKY` | Crecimiento versátil: `+5%` casi todo, grano (`+15%`), `joy` (`+6`), `workers` (`+6`), obra (`-5%`) | Estabilidad imperial, caballería/unidad noble y sinergias |
| **`DEMETER`** | `ELYSIAN_FIELDS` | Superávit poblacional: grano (`+30%`), madera (`+15%`), `workers` (`+8`), almacén (`+15%`), `joy` (`+4`) | Colonización rápida, ejércitos masivos y fertilidad |
| **`HESTIA`** | `GARDEN_OF_HESPERIDES` | Fortificación/infraestructura: obra (`-15%`), piedra (`+20%`), `joy` (`+8`), fe (`+20%`), almacén (`+20%`) | Resiliencia, desarrollo rápido de colonias y santuarios |

*(Los valores exactos vigentes en Milestone 1 están en [constants.ts](file:///home/vgharinero/Code/vgharinero/delos-project/src/lib/game/constants.ts) y migrarán al Pipeline de Modificadores descrito en [07-EXTENSIBILITY-AND-ENGINE.md](./07-EXTENSIBILITY-AND-ENGINE.md).)*

---

## 4. Panteón Compartido de 12 Dioses Menores (`[Canon Objetivo]`)

- **Nivel Cuenta / Imperio:** la primera vez que una polis del jugador alcanza Era II, Era III o Era IV, el jugador elige **1 de 2 Dioses Menores** asignados a su Dios Mayor.
- **Resultado:** 1 Dios Mayor + 3 Dioses Menores = **8 builds únicas (`2 × 2 × 2`) por Dios Mayor** (**48 combinaciones totales** en el juego) sin disparar el coste de arte y balance a 36 dioses distintos.
- Cada Dios Menor otorga: **1 Pasiva permanente**, **1 Poder Divino** (coste en `faith` + cooldown compartido por cuenta) y **1 Unidad Mítica** reclutable en `TEMPLE`.

### 4.1 Emparejamiento 2-a-2 por Dios Mayor (Equilibrado: cada Dios Menor aparece 3 veces)

| Dios Mayor | Era II — Clásica (elige 1) | Era III — Heroica (elige 1) | Era IV — Mítica (elige 1) |
| --- | --- | --- | --- |
| **`ZEUS`** | `ATHENA` / `HERMES` | `APOLLO` / `DIONYSUS` | `HEPHAESTUS` / `NIKE` |
| **`POSEIDON`** | `HERMES` / `ARES` | `APOLLO` / `ARTEMIS` | `HELIOS` / `HEPHAESTUS` |
| **`HADES`** | `ARES` / `PERSEPHONE` | `ARTEMIS` / `DIONYSUS` | `HECATE` / `NIKE` |
| **`HERA`** | `ATHENA` / `PERSEPHONE` | `APHRODITE` / `APOLLO` | `NIKE` / `HECATE` |
| **`DEMETER`** | `PERSEPHONE` / `HERMES` | `DIONYSUS` / `APHRODITE` | `HELIOS` / `HEPHAESTUS` |
| **`HESTIA`** | `ATHENA` / `ARES` | `APHRODITE` / `ARTEMIS` | `HECATE` / `HELIOS` |

### 4.2 Catálogo de los 12 Dioses Menores

| Era | Dios Menor | Pasiva principal | Poder Divino (`faith` + cooldown) | Unidad Mítica (en `TEMPLE`) |
| --- | --- | --- | --- | --- |
| **II — Clásica** | **`ATHENA`** | Defensa de `WALL` e infantería (`PHALANX`) | **Égida Protectora:** reduce el daño recibido en una polis durante una ventana corta | **Minotauro** (ruptura y choque frontal) |
| **II — Clásica** | **`HERMES`** | Velocidad naval/comercial y capacidad de carga | **Viento Favorable:** acelera una flota propia en tránsito hacia su destino | **Centauro** (hostigador veloz / exploración) |
| **II — Clásica** | **`ARES`** | Ataque de infantería y botín en asaltos | **Furia Marcial:** bonus temporal de ataque para una expedición terrestre | **Cíclope** (daño pesado contra estructuras) |
| **II — Clásica** | **`PERSEPHONE`** | Producción de grano y fracción protegida en `WAREHOUSE` | **Cosecha de Primavera:** impulso temporal de producción de grano en una polis | **Sátiro** (guerrero ágil / apoyo en bosque) |
| **III — Heroica** | **`APOLLO`** | Precisión de arqueros y alcance del Oráculo | **Visión de Delfos:** revela información extra (incl. Doctrina Defensiva) en un objetivo | **Esfinge** (exploración mítica y control) |
| **III — Heroica** | **`DIONYSUS`** | Techo/bono de `Joy` y resistencia de caballería | **Fiesta Dionisíaca:** eleva `Joy` y moral defensiva en una polis | **Hidra** (mítico pesado / regeneración en combate) |
| **III — Heroica** | **`APHRODITE`** | Crecimiento poblacional (`HOUSING`) y eficacia comercial | **Concordia Cívica:** reduce coste/tiempo de mantenimiento temporal en una polis | **Sirena** (naval mítica de apoyo y desvío) |
| **III — Heroica** | **`ARTEMIS`** | Daño y recompensa frente a `MONSTER_LAIR`/`BARBARIAN_CAMP` | **Emboscada Lunar:** bonus de emboscada en bosques o defensa de Santuario | **Quimera** (cazadora versátil de asalto) |
| **IV — Mítica** | **`HEPHAESTUS`** | Producción de oro y blindaje de tropas/flota | **Forja Divina:** refuerza temporalmente armadura de una guarnición o flota | **Coloso de Bronce** (tanque acorazado de élite) |
| **IV — Mítica** | **`HECATE`** | Tasa de `faith` y potencia de unidades míticas | **Velo de la Encrucijada:** oculta la composición exacta ante espionaje básico | **Empusa** (terror mítico anti-humano) |
| **IV — Mítica** | **`HELIOS`** | Visión de Oráculo ampliada y daño de asedio | **Fuego Solar:** potencia asedio y quema parte de defensas fijas | **Fénix** (impacto aéreo/mítico de largo alcance) |
| **IV — Mítica** | **`NIKE`** | Gloria en reportes y moral decisiva en batallas grandes | **Marcha Triunfal:** bonus a una expedición decisiva o SAC sobre Bastión/Titán | **Pegaso Alado** (choque supremo / intercepción) |

### 4.3 Diagrama del Panteón de Cuenta

```mermaid
flowchart TD
  MG["Dios Mayor (1 de 6, permanente)"] --> E2["Era II Clasica: elige 1 de 2"]
  E2 --> E2A["ATHENA / HERMES / ARES / PERSEPHONE"]
  E2A --> E3["Era III Heroica: elige 1 de 2"]
  E3 --> E3A["APOLLO / DIONYSUS / APHRODITE / ARTEMIS"]
  E3A --> E4["Era IV Mitica: elige 1 de 2"]
  E4 --> E4A["HEPHAESTUS / HECATE / HELIOS / NIKE"]
  E4A --> BUILD["Build final: 1 Dios Mayor + 3 Menores (48 combinaciones)"]
```
