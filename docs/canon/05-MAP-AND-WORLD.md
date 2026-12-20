# 05 — Mapa Procedural, Islas, Reinos y Colonización

> Estado general: rejilla `24×18` determinista con `alea` + `simplex-noise`, 7 biomas y 4 tipos de POI en [map-generator.ts](file:///home/vgharinero/Code/vgharinero/delos-project/src/lib/game/map-generator.ts) **`[Implementado — Milestone 1]`**; clustering de IDs de islas, coordenadas `Reino:Isla:(q,r)`, tamaños configurables, `REALM_BASTION` y progresión en 3 escalones **`[Canon Objetivo]`**.

---

## 1. Progresión Geográfica en 3 Escalones

En vez de desbloquear todo el mapa desde el minuto uno, la expansión sigue la fantasía clásica griega:

```mermaid
flowchart LR
  S1["Escalon 1: Tu Isla Natal (Tierra - Era I)"] -->|"SHIPYARD + Era II"| S2["Escalon 2: Archipielago de tu Reino (Mar)"]
  S2 -->|"TEMPLE + Era III + Rito de Cruce de Reinos"| S3["Escalon 3: Los otros 5 Reinos (Viaje Mitico)"]
```

1. **Tu Isla natal (Era I — Tierra):** tus tropas terrestres se mueven libremente por tu isla para limpiar Campamentos Bárbaros, Guaridas cercanas y preparar tu primera expansión local.
2. **Archipiélago de tu Reino (Era II — Mar):** al construir `SHIPYARD` y barcos, cruzas el mar para comerciar, saquear, colonizar otras islas y disputar `SACRED_SHRINE` dentro de tu reino.
3. **Los otros 5 Reinos (Era III — Devoción):** al alcanzar Era III y completar el **`Rito de Cruce de Reinos`** en `TEMPLE`, abres rutas hacia los otros 5 reinos (mayor tiempo y coste logístico) para aprovechar sus rasgos naturales y disputar sus Santuarios y Bastiones.

---

## 2. Sistema de Coordenadas Canónico (`[Canon Objetivo]`)

Inspirado en la claridad de *OGame* (`galaxia:sistema:planeta`), pero adaptado a islas hexagonales:

- **Formato canónico:** **`Reino:Isla:(q,r)`**
  - Ejemplo numérico: **`1:04:(12,-3)`**
  - Ejemplo legible en UI: **`OLY · Isla 04 · (12, -3)`**
- **Isla `00`:** reservada para casillas de mar abierto (`DEEP_SEA` / `COASTAL_SEA`), donde transitan flotas.
- **Clustering determinista de islas:** el generador agrupa componentes conexos de hexágonos de tierra (`BEACH`, `PLAINS`, `FOREST`, `MOUNTAIN`, `SACRED_GROVE`) usando la semilla del universo (`mapSeed`), asignando un **ID secuencial (`01..N`) y nombre mítico determinista** a cada isla sin depender de almacenamiento extra.
- **Tamaños de mapa configurables en `/install` (`[Canon Objetivo]`):** `small` (comunidades pequeñas), `normal` (referencia actual `24×18` por reino) y `vast` (servidores grandes).

---

## 3. Los 6 Reinos y sus Rasgos Naturales

Cada reino tiene paleta visual propia ([constants.ts](file:///home/vgharinero/Code/vgharinero/delos-project/src/lib/game/constants.ts)), monstruos/POIs temáticos y **bonos naturales de terreno** aplicables a cualquier polis fundada en él (sea cual sea el Dios Mayor del jugador):

| Código | ID (`realm`) | Dios Patrón | Rasgo natural de recursos/terreno (`[Canon Objetivo]`) |
| --- | --- | --- | --- |
| `1` | **`OLYMPUS`** | `ZEUS` | Equilibrado de altura: vetas de `gold`, `SACRED_GROVE` frecuentes y pasos de `MOUNTAIN`. |
| `2` | **`ATLANTIS`** | `POSEIDON` | Archipiélago marítimo: rico en `wood`, pesca (`grain`) y navegación ágil. |
| `3` | **`TARTARUS`** | `HADES` | Volcánico y pétreo: ricas vetas de `stone` y `gold`, menos praderas. |
| `4` | **`SKY`** | `HERA` | Terrazas altas: equilibrio entre `grain`, `wood` y alta estabilidad de `Joy`. |
| `5` | **`ELYSIAN_FIELDS`** | `DEMETER` | Llanuras fértiles: máxima abundancia de `grain` y `wood` para crecimiento rápido. |
| `6` | **`GARDEN_OF_HESPERIDES`** | `HESTIA` | Enclaves resguardados: bonos a `stone`, `faith` y reservas defensivas. |

---

## 4. Entidades del Mapa

| Entidad | Tipo | Control | Mecánica principal |
| --- | --- | --- | --- |
| **Polis** | Capital / Colonia | Jugador (**Inconquistable**) | Base económica y militar; saqueable solo por encima de la fracción protegida del `WAREHOUSE`. |
| **`BARBARIAN_CAMP`** | POI PvE rotativo | Neutral (IA) | Combate rápido que otorga recursos físicos (`wood`, `stone`, `grain`, `gold`) para sostener el bucle de 5 minutos. |
| **`MONSTER_LAIR`** | POI PvE rotativo | Neutral (IA) | Guardias míticas (Hidra, Cíclope, Minotauro, Arpías); sueltan **`relics`**, `ambrosia` y botín alto. |
| **`ANCIENT_RUINS`** | POI PvE rotativo | Neutral (IA) | Expediciones de exploración con resultados con semilla (recursos, mercenarios, `relics`, pistas o emboscadas). |
| **`SACRED_SHRINE`** | Territorio PvP (**3–5 por reino**) | **Conquistable** (Jugador / Alianza) | Se sostiene con guarnición. Da `faith` extra y buff regional mientras se controla. |
| **`REALM_BASTION`** | Fortaleza PvP (**1 por reino**) | **Conquistable** (Alianza vía SAC) | Objetivo estratégico de Era III+; otorga título de **Hegemón del Reino** y bonus global a la alianza. |
| **Titán Mundial** | Evento Global | Raid de servidor | Jefe mítico temporal (Cronos, Tifón, Atlas…); ranking de daño individual y de alianza con recompensa de `relics`, `ambrosia` y títulos. |

- Los POIs PvE consumidos se programan con **`respawnsAt`** y se regeneran de forma perezosa y determinista al consultar el mapa (cero cron jobs).

---

## 5. Reglas de Colonización

- **Tope de Polis por Cuenta:** inicia en `2` (Capital + 1 Colonia) y escala con la investigación **`Colonización`** en `ACADEMY` (referencia objetivo: **6–8 polis** en servidores estándar, configurable por instancia).
- **Requisitos según destino:**
  - **Hex libre en tu Isla natal:** unidad **Colono terrestre** + recursos de fundación.
  - **Hex libre en otra Isla de tu Reino:** **Barco Colono** (`SHIPYARD`, Era II).
  - **Hex libre en otro Reino:** **Barco Colono** + **`Rito de Cruce de Reinos`** (`TEMPLE`, Era III).
- **Solo terrenos edificables (`buildable: true`):** `BEACH`, `PLAINS`, `FOREST` o `SACRED_GROVE`. Nunca `DEEP_SEA`, `COASTAL_SEA`, `MOUNTAIN` ni hexes ya ocupados.
- **Estado de nacimiento:** toda nueva colonia nace en **Era I — Arcaica** con `AGORA` 1, `WAREHOUSE` 1 y `HOUSING` 1.
