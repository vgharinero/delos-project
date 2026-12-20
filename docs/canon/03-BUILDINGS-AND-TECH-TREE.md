# 03 — Edificios Core y Doble Árbol de Progreso (Ciencia + Devoción)

> Estado general: 10 edificios (`LUMBER_MILL`, `STONE_QUARRY`, `GRAIN_FARM`, `GOLD_MINE`, `AGORA`, `TEMPLE`, `AMPHITHEATER`, `WAREHOUSE`, `BARRACKS`, `SHIPYARD`) **`[Implementado — Milestone 1]`**; los 4 edificios nuevos (`HOUSING`, `ACADEMY`, `MARKET`, `WALL`), las 4 Eras por polis y el doble árbol de Ciencia y Devoción **`[Canon Objetivo]`**.

---

## 1. Catálogo de los 14 Edificios Core

Todos los edificios viven en **Registros declarativos** (ver [07-EXTENSIBILITY-AND-ENGINE.md](./07-EXTENSIBILITY-AND-ENGINE.md)), agrupados en 4 categorías:

| ID | Categoría | Era mín. | Prerrequisito base | Función económica / táctica | Estado |
| --- | --- | --- | --- | --- | --- |
| **`AGORA`** | Cívico | I | Ninguno (inicial Niv. 1) | **Centro Urbano:** controla la **Era física** de la polis, acelera obras y aporta base de `Workers`/`Joy`. | `[Implementado]` (ampliado con Eras) |
| **`HOUSING`** | Cívico | I | Ninguno | **Viviendas:** techo principal de **Población (`Workers`)** estilo Casas de *Age of Mythology*. | `[Canon Objetivo]` (nuevo) |
| **`WAREHOUSE`** | Cívico | I | Ninguno (inicial Niv. 1) | **Almacén:** capacidad de `wood`/`stone`/`grain`/`gold` + **fracción protegida anti-saqueo** (ej. 15–20%). | `[Implementado]` (ampliado con protección) |
| **`AMPHITHEATER`** | Cívico | II | `AGORA` 2 | **Anfiteatro:** principal fuente de **Alegría (`Joy`)** para sostener bonos productivos hasta `+20%`. | `[Implementado]` |
| **`MARKET`** | Cívico | II | `AGORA` 2 + `WAREHOUSE` 2 | **Mercado:** ofertas P2P, envíos entre tus polis y Mercader NPC de emergencia. | `[Canon Objetivo]` (nuevo) |
| **`LUMBER_MILL`** | Recursos | I | Ninguno (inicial Niv. 1) | Produce `wood`. | `[Implementado]` |
| **`STONE_QUARRY`** | Recursos | I | Ninguno (inicial Niv. 1) | Produce `stone`. | `[Implementado]` |
| **`GRAIN_FARM`** | Recursos | I | Ninguno (inicial Niv. 1) | Produce `grain` (sostiene tropas/marchas) y apoyo menor a `Workers`/`Joy`. | `[Implementado]` |
| **`GOLD_MINE`** | Recursos | I | Ninguno | Produce `gold` (consume `Workers` y genera `-1` de `Joy` por nivel). | `[Implementado]` |
| **`ACADEMY`** | Saber y Fe | I–II | `AGORA` 1 | **Academia:** investiga el árbol de **Ciencia / Sabiduría** (a nivel Imperio/cuenta, coste en recursos físicos). | `[Canon Objetivo]` (nuevo) |
| **`TEMPLE`** | Saber y Fe | I–II | `AGORA` 1 | **Templo:** genera/almacena **`faith`**, investiga **Devoción** y recluta **Unidades Míticas**. | `[Implementado]` (ampliado) |
| **`BARRACKS`** | Militar | I | `AGORA` 1 | **Cuartel:** recluta unidades terrestres **Humanas**, **Asedio** y **Héroes** (en Era III+). | `[Implementado]` (ampliado) |
| **`SHIPYARD`** | Militar | II | `BARRACKS` 2 + Era II | **Astillero / Puerto:** construye **Flotas** (exploradores, transportes, guerra, colonos). Abre el archipiélago. | `[Implementado]` (ajustar Era II) |
| **`WALL`** | Militar | II | `STONE_QUARRY` 2 + `BARRACKS` 1 | **Muralla y Fortificaciones:** bono defensivo de polis y desbloqueo de **Defensas Fijas**. | `[Canon Objetivo]` (nuevo) |

> **Nota de migración desde Milestone 1:** las polis existentes en bases de datos previas recibirán `HOUSING` (Niv. 1), `ACADEMY` (Niv. 0), `MARKET` (Niv. 0) y `WALL` (Niv. 0) en la migración correspondiente, recalibrando la fórmula de `maxWorkers` para que nadie caiga bruscamente en déficit de eficiencia.

---

## 2. Grafo de Desbloqueo de Edificios y Eras

```mermaid
flowchart TD
  AG["AGORA (Centro Urbano)"] --> HO["HOUSING (Poblacion)"]
  AG --> WH["WAREHOUSE (Almacen + Anti-saqueo)"]
  AG --> RES["LUMBER_MILL / STONE_QUARRY / GRAIN_FARM / GOLD_MINE"]
  AG --> AC["ACADEMY (Ciencia - Imperio)"]
  AG --> TE["TEMPLE (Fe / Devocion / Miticos)"]
  AG --> BA["BARRACKS (Humanos / Asedio / Heroes)"]

  AG --> E2["Ascenso a Era II: Clasica"]
  E2 --> AM["AMPHITHEATER (Alegria)"]
  E2 --> MK["MARKET (Comercio P2P / NPC)"]
  WH --> MK
  BA --> WA["WALL (Muralla + Defensas fijas)"]
  E2 --> WA
  BA --> SH["SHIPYARD (Puerto / Flota naval)"]
  E2 --> SH

  AC --> E3["Ascenso a Era III: Heroica"]
  TE --> E3
  E3 --> RX["Cruce de Reinos + Heroes + Bastiones"]
  E3 --> E4["Ascenso a Era IV: Mitica"]
  E4 --> TIT["Miticos supremos + Titanes Mundiales"]
```

---

## 3. Doble Árbol de Progreso (`[Canon Objetivo]`)

La cola del canal **`Saber y Fe`** en `QueueDock` gestiona dos árboles distintos que responden a dos fantasías complementarias:

### 3.1 Árbol 1 — Ciencia / Sabiduría (`ACADEMY`, a nivel de Cuenta / Imperio)

- **Alcance:** compartido por todas las polis de la cuenta (estilo *OGame*).
- **Coste:** recursos físicos (`wood`, `stone`, `grain`, `gold`) + nivel de `ACADEMY` en la polis que lanza la investigación.
- **3 Ramas principales:**
  1. **Economía y Logística:** *Arquitectura* (tiempo de obra), *Agronomía* (grano/sostén), *Minería* (oro/piedra), *Logística y Carga* (capacidad de convoyes/botín), *Colonización* (techo máximo de polis: base 2 → hasta 6–8+).
  2. **Guerra Terrestre:** *Metalurgia de Bronce* (ataque/armadura base), *Táctica de Falange* (infantería), *Tiro Compuesto* (distancia), *Cría Ecuestre* (caballería), *Ingeniería de Asedio* (arietes/catapultas contra `WALL`).
  3. **Mar y Vigilancia:** *Cartografía Naval* (velocidad de flota), *Casco Naval* (casco/transporte), *Espionaje* (calidad de informes y contraespionaje), *Oráculo de Vigilancia* (radio de detección de flotas en tránsito, tipo *Sensor Phalanx*).

```mermaid
flowchart LR
  AC["ACADEMY"] --> ECO["Rama Economia y Logistica"]
  ECO --> ARQ["Arquitectura"]
  ECO --> AGR["Agronomia"]
  ECO --> MIN["Mineria"]
  ECO --> LOG["Logistica / Carga"]
  LOG --> COL["Colonizacion (Tope de Polis)"]

  AC --> WAR["Rama Guerra"]
  WAR --> MET["Metalurgia de Bronce"]
  MET --> FAL["Tactica de Falange"]
  MET --> TIR["Tiro Compuesto"]
  MET --> ECU["Cria Ecuestre"]
  FAL --> ASE["Ingenieria de Asedio"]

  AC --> SEA["Rama Mar y Vigilancia"]
  SEA --> CAR["Cartografia Naval"]
  CAR --> CAS["Casco Naval"]
  SEA --> ESP["Espionaje"]
  ESP --> ORA["Oraculo de Vigilancia"]
```

### 3.2 Árbol 2 — Devoción / Religión (`TEMPLE`, coste en `faith`)

- **Alcance:** desbloqueos espirituales de cuenta (progreso pagado exclusivamente con **`faith`** 100% in-game + nivel requerido de `TEMPLE`).
- **Propósito:** en lugar de resolver la expansión entre reinos y los poderes divinos con "ciencia espacial", Delos Project usa **Devoción**.

```mermaid
flowchart LR
  TE["TEMPLE (Faith)"] --> MIS["Misterios del Templo (+tasa y tope de Fe)"]
  MIS --> HERO["Despertar Heroico (+limite y fuerza de Heroes)"]
  MIS --> SIN["Sintonia de Santuarios (+bono y defensa en Santuarios)"]
  HERO --> CROSS["Rito de Cruce de Reinos (Era III: viaje y colonias externas)"]
  SIN --> CROSS
  CROSS --> TITAN["Ritos Mata-Titanes (+dano y botin vs Titanes en Era IV)"]
```

| Devoción | Requisito guía | Efecto principal |
| --- | --- | --- |
| **Misterios del Templo** | `TEMPLE` 2 + Era II | Aumenta tasa de generación y capacidad máxima de `faith`. |
| **Despertar Heroico** | `TEMPLE` 4 + Era III | Desbloquea/amplía límite de **Héroes** activos y su eficacia anti-mítica. |
| **Sintonía de Santuarios** | `TEMPLE` 3 + Era II | Potencia el rendimiento de `faith` y defensa de guarnición en `SACRED_SHRINE` propios. |
| **Rito de Cruce de Reinos** | `TEMPLE` 6 + Era III + `Misterios` | **Llave obligatoria** para enviar flotas y colonizar en los otros 5 Reinos. |
| **Ritos Mata-Titanes** | `TEMPLE` 8 + Era IV | Multiplica daño contra **Titanes Mundiales** y calidad del botín de `relics`. |

---

## 4. Reglas de Cola de Construcción e Investigación

- **`[Implementado — Milestone 1]`:** máximo `2` elementos simultáneos en la cola de obras (`MAX_BUILDING_QUEUE_ITEMS = 2`), evaluados por timestamps UTC.
- **`[Canon Objetivo]`:**
  - La cola de **`Saber y Fe`** admite al menos `1` investigación de Ciencia y `1` rito de Devoción simultáneos (configurable por servidor, nunca bloqueados tras `ambrosia` de pago).
  - Cancelar una obra o investigación en cola reembolsa los recursos proporcionalmente o según la política definida en el motor puro (`src/lib/game/`), **siempre en transacción atómica**.
