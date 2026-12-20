# 07 — Extensibilidad (Nivel 2) e Invariantes del Motor

> Estado general: motor *zero-cron* determinista, dual DB (`pglite` + `pg`) y tests Vitest **`[Implementado — Milestone 1]`**; arquitectura completa de Registros Data-Driven, migración de `pgEnum` a `text` + Zod, Pipeline de Modificadores y Universe Packs **`[Canon Objetivo]`**.

---

## 1. Arquitectura Extensible Nivel 2: Registros Data-Driven + Universe Packs

El objetivo es mantener el espíritu moddeable de **XG Proyect** con la seguridad de tipos de TypeScript moderno — **sin** caer en el caos inseguro de ejecutar scripts arbitrarios en caliente desde `/admin`.

### 1.1 Registros Declarativos Tipados

Toda entidad extensible se define como **dato puro** en un registro tipado (validado con `zod`), en lugar de lógica dispersa:

- `BuildingRegistry` (los 14 edificios core + cualquier añadido)
- `UnitRegistry` (humanas, héroes, míticas, flota)
- `DefenseRegistry` (defensas fijas de `WALL`)
- `TechRegistry` (Ciencia en `ACADEMY`)
- `DevotionRegistry` (Devoción en `TEMPLE`)
- `MajorGodRegistry` (6 dioses mayores)
- `MinorGodRegistry` (12 dioses menores + tabla de emparejamiento)
- `DivinePowerRegistry` (poderes activos con coste de `faith` y cooldown)
- `DoctrineRegistry` (doctrinas tácticas)
- `RealmRegistry` (6 reinos y sus rasgos naturales)
- `PoiRegistry` & `RelicRegistry`

### 1.2 Regla de Esquema de Base de Datos (`text` + Zod)

- **`[Implementado — Milestone 1]`:** [schema.ts](file:///home/vgharinero/Code/vgharinero/delos-project/src/db/schema.ts) usa `pgEnum` para `realm_type`, `god_type`, `building_type` y `poi_type`.
- **`[Canon Objetivo]` (Ley de Hierro #6):**
  - **Prohibido añadir nuevos `pgEnum` rígidos** para entidades extensibles (unidades, tecnologías, devociones, dioses menores, poderes, reliquias, doctrinas).
  - Las tablas nuevas (y la migración progresiva de las existentes) usan columnas **`text`** validadas en runtime con **Zod** contra el Registro activo de la instancia.
  - Esto permite añadir un nuevo edificio, dios menor o unidad mediante un Universe Pack **sin hacer `ALTER TYPE` en PostgreSQL ni romper PGlite**.

### 1.3 Pipeline Componible de Modificadores

Queda prohibido dispersar condicionales del tipo `if (god === 'ZEUS') ...` por el motor. Todo cálculo económico, temporal, poblacional o de combate pasa por un único pipeline determinista:

```mermaid
flowchart LR
  BASE["Valor Base (Registro)"] --> ADD["+ Aditivos (planos)"]
  ADD --> MUL["x Multiplicativos (%)"]
  MUL --> CLAMP["Clamp (limites min/max)"]
  CLAMP --> OUT["Valor Final + Desglose para Tooltip UI"]
```

**Fuentes ordenadas de modificadores (`ModifierSource`):**
`major_god` → `minor_god` → `realm` → `era` → `tech` → `devotion` → `shrine` → `bastion` → `divine_power` → `terrain` → `doctrine` → `server_config`.

Beneficio extra: el mismo pipeline devuelve el **desglose estructurado** para que los tooltips de UI muestren exactamente de dónde sale cada `+15%` o `-10%`.

### 1.4 Universe Packs y Perfil de Instancia

- Un **Universe Pack** es un módulo declarativo (TS o JSON validado por Zod) que puede:
  - Registrar nuevos edificios, unidades, dioses menores, tecnologías, POIs o eventos.
  - Sobrescribir fórmulas/constantes de balance o presets de velocidad (`classic`, `heroic`, `titan`, `crazy`).
  - Aportar claves i18n propias (`en` / `es`).
- Un **Perfil de Instancia** define el nombre, branding, packs activos y reglas de un servidor concreto (por ejemplo, el servidor oficial del autor vs un servidor privado de amigos).

---

## 2. Invariantes Técnicas Inviolables

### 2.1 Zero-Cron Determinista (Ley de Hierro #1)
- Toda simulación (recursos, colas de obras, Ciencia, Devoción, reclutamiento, expediciones, intercepciones, ofertas de Mercado, respawn de POIs y cierre de Titanes) se evalúa de forma **perezosa** usando timestamps UTC (`Date.now()`) y fracciones sub-enteras.
- Prohibido introducir dependencias obligatorias en `cron`, Redis, colas externas o procesos daemon para que el juego avance. Un despliegue **\$0/mes** (Vercel Hobby + Neon/Supabase o Docker básico) debe seguir siendo 100% funcional.
- Toda aleatoriedad del mundo (mapas, islas, POIs, botín de Ruinas) usa **PRNG con semilla determinista** (`alea`).

### 2.2 Paridad Dual DB: `pglite` + `pg` (Ley de Hierro #2)
- Todo esquema, migración y consulta Drizzle debe funcionar idénticamente en **`@electric-sql/pglite`** (`.data/delos-db`, desarrollo local zero-config) y **`pg`** (PostgreSQL real en producción).
- Evitar extensiones o sintaxis SQL exclusivas de una sola variante.

### 2.3 Server-Authoritative y Motor Puro (Ley de Hierro #7)
- Todas las reglas de negocio, fórmulas, validaciones y resolución de batallas viven en funciones puras dentro de **`src/lib/game/`**.
- **Prohibido duplicar fórmulas en componentes React:** el cliente solo interpola visualmente el estado entregado por el servidor (ej. contadores de recursos o posición de flotas en `HexMapCanvas`).
- Todo módulo puro en `src/lib/game/` requiere cobertura de tests unitarios en **Vitest** (`src/lib/game/__tests__/`).

### 2.4 Transacciones Atómicas e Idempotencia
- Toda mutación que gaste o transfiera recursos, encole acciones, acepte ofertas de Mercado, resuelva una expedición o reparta recompensas de Titán **debe ejecutarse en transacción atómica** con comprobación de estado previo para impedir *double-spend* o cobros duplicados bajo peticiones concurrentes.

### 2.5 Seguridad de Contenido y Autenticación
- Sesiones validadas siempre en servidor.
- **Markdown de Alianzas y Foro** siempre sanitizado (cero `dangerouslySetInnerHTML` sin sanitizador estricto).
- Los embeds `[[report:ID]]` y `[[coord:...]]` se parsean como tokens estructurados, nunca como HTML crudo.

### 2.6 Localización Bilingüe Obligatoria (EN / ES) (Ley de Hierro #8)
- Todas las etiquetas visibles, errores de API orientados al usuario, nombres de entidades, tooltips y correos/notificaciones se añaden **a la vez** en `messages/en.json` y `messages/es.json` usando `next-intl`.
- Cero strings hardcodeados en JSX/TSX.

---

## 3. Estándar de Verificación

Antes de dar por terminado cualquier cambio de código:

```bash
pnpm typecheck
pnpm lint
pnpm test
```

*(Además, para cambios en BD o rutas API de juego, verificar en local con PGlite que la ruta `/install` y el flujo principal siguen funcionando.)*
