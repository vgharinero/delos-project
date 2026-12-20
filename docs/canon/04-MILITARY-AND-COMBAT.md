# 04 — Militar, Doctrinas, Combate, Flotas y Vigilancia

> Estado general: **`[Canon Objetivo]`**. Actualmente en Milestone 1 solo existen edificios de soporte (`BARRACKS`, `SHIPYARD`), el cálculo base de distancia/tiempo en [map-generator.ts](file:///home/vgharinero/Code/vgharinero/delos-project/src/lib/game/map-generator.ts) y el campo `nightTruceEnabled` en `server_config`.

---

## 1. Familias de Unidades y Defensas Fijas

### 1.1 Las 4 Familias Móviles

| Familia | Edificio | Recurso clave | Rol táctico |
| --- | --- | --- | --- |
| **Humanas** | `BARRACKS` | `wood`, `stone`, `grain`, `gold` | Núcleo del ejército: **Milicia/Peltasta**, **Hoplita** (infantería), **Arquero/Hondero** (distancia), **Hippeis** (caballería), **Ariete** y **Catapulta** (asedio). |
| **Héroes** | `AGORA` / `BARRACKS` (Era III+) | Recursos + `relics` + `Devoción` | Pocas unidades con identidad propia; **counter natural de Unidades Míticas** y jefes de expedición. |
| **Míticas** | `TEMPLE` | Recursos + `faith` | Bestias únicas desbloqueadas por **Dios Mayor + 3 Dioses Menores** (ej. Minotauro, Centauro, Cíclope, Hidra, Quimera, Coloso, Fénix, Pegaso). |
| **Flota Naval** | `SHIPYARD` (Era II+) | `wood`, `grain`, `gold` | **Barco Explorador** (espionaje), **Galera de Transporte** (carga tropas/botín), **Birreme** (rápido/interceptor), **Trirreme** (línea), **Barco de Fuego Griego** (anti-flota pesada), **Barco Colono**. |

### 1.2 Defensas Fijas de Polis (`WALL`, Era II+)

- **Torre de Vigía** (detección ligera y hostigamiento).
- **Balista** (anti-infantería/caballería).
- **Batería / Cadena Costera** (fuego contra desembarco y flotas cerca de la playa).
- **Sifón de Fuego Griego** (defensa pesada anti-flota/asedio).
- **Recuperación parcial post-batalla (estilo OGame):** un porcentaje fijo de defensas fijas destruidas (ej. `50–70%`) se reconstruye tras el combate para que un ataque no borre semanas de fortificación.

---

## 2. Triángulo Táctico (`Age of Mythology` × `OGame`)

```mermaid
flowchart LR
  HUM["Humanos"] -- "Vencen en numero" --> HER["Heroes"]
  HER -- "Bono anti-mitico" --> MYT["Unidades Miticas"]
  MYT -- "Aura y fuerza bruta" --> HUM

  INF["Infanteria (Hoplita)"] -- "Frena" --> CAV["Caballeria (Hippeis)"]
  CAV -- "Flanquea" --> RNG["Distancia (Arquero)"]
  RNG -- "Hostiga" --> INF

  SIE["Asedio (Ariete/Catapulta)"] -- "Destruye" --> WALL["Muralla y Defensas"]
```

---

## 3. Tierra vs Mar y Resolución en Fases Deterministas

La geografía determina **cómo** ocurre la batalla:

1. **Misma Isla (Marcha Terrestre):** no exige barcos; se salta la Fase Naval y va directo a la **Fase Terrestre** en el hex destino.
2. **Otra Isla u Otro Reino (Expedición Naval):** exige **Galeras de Transporte** para tropas + **Flota Escolta** recomendada.
   - **Fase 1 — Choque Naval:** se enfrentan flotas escolta y defensas costeras. **Si los escoltas atacantes son destruidos, los transportes se hunden antes de desembarcar** (ninguna tropa terrestre llega a luchar).
   - **Fase 2 — Desembarco y Batalla Terrestre:** hasta **6 rondas deterministas** aplicando triángulo táctico, bonos de `WALL`, **Doctrinas Tácticas** y **Terreno**.
   - **Fase 3 — Saqueo y Despojos:** se extrae botín limitado por la capacidad de carga viva y respetando la fracción protegida del `WAREHOUSE` defensor.

```mermaid
flowchart TD
  DEP["Expedicion lanzada (path + doctrinas + timestamp)"] --> TIPO{"Misma isla?"}
  TIPO -- "Si (Tierra)" --> LAND["Fase Terrestre (max 6 rondas + Terreno + Doctrina + Muralla)"]
  TIPO -- "No (Mar)" --> NAV["Fase Naval (Escolta vs Flota/Cadena Costera)"]
  NAV --> WIN{"Sobrevive escolta?"}
  WIN -- "No" --> SINK["Transportes hundidos / Fallo de desembarco"]
  WIN -- "Si" --> BEACH["Desembarco (-penalizacion BEACH si aplica) + Fase Terrestre"]
  BEACH --> LAND
  LAND --> LOOT["Fase Saqueo (tope carga y % protegido WAREHOUSE)"]
  SINK --> REP["Genera Reporte Determinista Compartible"]
  LOOT --> REP
  REP --> RET["Regreso de supervivientes y botin (path inverso)"]
```

---

## 4. Impacto de los 7 Biomas (`map-generator.ts`)

| Bioma | Efecto táctico en combate |
| --- | --- |
| **`PLAINS`** | Bonus a **Caballería (`Hippeis`)** y cargas de flanqueo. |
| **`FOREST`** | Bonus defensivo a **Distancia (`Arqueros`)** y emboscadas; penaliza **Caballería**. |
| **`MOUNTAIN`** | **Efecto Termópilas:** fuerte bonus defensivo a **Infantería** y paso angosto. |
| **`BEACH`** | Penalización al atacante durante **desembarco anfibio**. |
| **`SACRED_GROVE`** | Potencia combate y aura de **Unidades Míticas** y `faith` en disputa. |
| **`COASTAL_SEA`** | Favorece maniobrabilidad de **Birremes** y fuego de defensas costeras. |
| **`DEEP_SEA`** | Favorece **Trirremes** y flotas pesadas de línea en mar abierto. |

---

## 5. Doctrinas Tácticas Secretas (Contra "Correr el Simulador y Ya")

- El **atacante** selecciona una doctrina al lanzar la expedición.
- El **defensor** mantiene configurada una **postura defensiva** por polis/santuario.
- Las doctrinas **no son visibles** en el mapa ni con espionaje básico; solo se revelan con **nivel alto de `Espionaje` o Poder de `APOLLO`**.

| Doctrina | Ventaja principal | Vulnerable frente a |
| --- | --- | --- |
| **`PHALANX`** (Falange) | +Defensa frontal y +Infantería | `ARROW_VOLLEY`, `MYTHIC_ASSAULT` |
| **`FLANK_CHARGE`** (Flanqueo) | +Caballería y daño a retaguardia/asedio | `PHALANX` |
| **`ARROW_VOLLEY`** (Lluvia de Flechas) | +Distancia en rondas iniciales | `FLANK_CHARGE`, `SWIFT_RAID` |
| **`MYTHIC_ASSAULT`** (Asalto Mítico) | +Potencia de Unidades Míticas y moral | `PHALANX` con **Héroes** |
| **`SWIFT_RAID`** (Incursión Rápida) | +Velocidad de saqueo y retirada con menos bajas | `PHALANX` bien guarnecida |

*(El simulador in-game siempre es **aproximado** y exige introducir suposiciones de doctrina/terreno; el resultado final se resuelve solo en el servidor.)*

---

## 6. Movimiento Vivo, Oráculo e Intercepciones (*Zero-Cron*)

- Toda expedición persiste en BD: `path` (lista ordenada de `{q, r}`), `departedAt`, `arrivesAt`, `returnAt`, `missionType` y `doctrine`.
- **Visualización viva:** `HexMapCanvas` interpola la posición exacta de barcos y ejércitos a lo largo de `path` en tiempo real sin polling agresivo.
- **Espionaje y Oráculo de Vigilancia:**
  - Los **Exploradores / Barcos Exploradores** revelan recursos, tropas, defensas y (a alto nivel) la Doctrina Defensiva.
  - La investigación **`Oráculo de Vigilancia`** habilita detectar **flotas en movimiento** dentro de un radio de hexágonos (equivalente mítico al *Sensor Phalanx* de *OGame*) para coordinar defensas o emboscadas.
- **Intercepciones en ruta:** el esquema persiste `path` y timestamps desde el día 1 para permitir calcular de forma perezosa y determinista el **hex y segundo exacto de encuentro (`t_intercept`)** entre dos expediciones (extensión directa del motor de flotas en Fase 2).

---

## 7. Reglas de PvP Justo y Esencia `OGame`

- **Fleet-Saving protegido:** enviar flotas y recursos en misiones de ida y vuelta sincronizadas para esquivar ataques mientras duermes es una **mecánica nuclear deseada**.
- **Tregua Nocturna (`server_config`):**
  - **Valor por defecto en canon competitivo/oficial: `OFF` (24/7 activo).**
  - Configurable en `/install` y `/admin` en 3 modos para servidores casuales:
    - `OFF`: combate abierto 24/7 con *fleet-saving* real.
    - `DEFENSE_BONUS`: `+100%` defensa a polis durante la ventana nocturna.
    - `STRICT_BLOCK`: bloquea la llegada de ataques PvP a polis durante la ventana nocturna (permite PvE y Santuarios/Bastiones).
- **Protección de Novatos:** protege cuentas nuevas/muy pequeñas frente a jugadores mucho más altos (proporción configurable). **Se rompe automáticamente** si el novato ataca a otro jugador.
- **Anti-Bashing:** límite configurable de ataques a la misma polis en una ventana de 24h (excluyendo guerras declaradas y Bastiones/Santuarios).

---

## 8. Reportes de Combate Compartibles

Cada batalla genera un **Reporte determinista** con ID único (`reportId`) que almacena:
- Fase Naval y Fase Terrestre (resumen por ronda y bajas).
- Doctrinas empleadas (reveladas tras la batalla), modificadores de terreno, `WALL` y Poderes Divinos activos.
- Botín extraído, defensas reconstruidas, cambio de control en Santuarios/Bastiones (si aplica) y gloria ganada.
- Enlace/token de **compartición directa** embebible en Foro y Alianza (`[[report:ID]]`).
