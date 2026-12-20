# 01 — Visión, Pilares y Reglas del Universo

> Estado general: identidad y setup white-label **`[Implementado — Milestone 1]`**; separación formal de perfiles, Santuarios/Bastiones, ciclo de temporadas y política completa de Ambrosía **`[Canon Objetivo]`**.

---

## 1. Identidad del Proyecto

**Delos Project** es un **motor/plataforma open-source de estrategia de navegador ambientado en la mitología griega**: sucesor espiritual de **XG Proyect / XNova**, fusionando la profundidad estratégica de flotas de *SpaceInvasion / OGame* con la identidad asimétrica, Eras, Dioses y unidades míticas de *Age of Mythology*.

Sus cuatro pilares innegociables son:

1. **Legibilidad y profundidad real:** decisiones significativas (dioses menores, doctrinas ocultas, biomas, gestión de población y alegría) que impiden reducir el juego a "ejecutar un simulador y ya".
2. **Self-hosting trivial (\$0/mes viable):** cualquiera puede levantar su propio universo en segundos (PGlite local, Docker o Neon/Supabase + Vercel hobby) sin cron jobs ni workers de pago.
3. **Respeto por el tiempo del jugador:** progreso acumulativo seguro (polis inconquistables) combinado con emoción táctica 24/7 (*fleet-saving*, espionaje, Oráculo y disputa de Santuarios/Bastiones).
4. **Integridad competitiva total:** cero pay-to-win.

---

## 2. Motor Open-Source (White-Label) vs Servidor Oficial

Para imitar el éxito de **XG Proyect / XNova** sin contaminar el repositorio público con decisiones particulares de una sola comunidad:

- **Repositorio `delos-project` (`[Canon Objetivo]` — Ley de Hierro #5):**
  - Es **100% agnóstico y *white-label***.
  - **Prohibido** hardcodear en código fuente, textos i18n base o assets por defecto el nombre, lore local, dominio, reglas específicas o promociones del servidor oficial del autor.
  - Toda identidad de una instancia (`universeName`, velocidades, tamaño de mapa, reglas de Tregua Nocturna, protección de novatos, anti-bashing, tienda cosmética habilitada o no) vive en **`server_config`** (gestionado por `/install` y `/admin`) + un **Perfil de Instancia** opcional (variables de entorno / Universe Pack).
- **Servidor Oficial del autor:**
  - Ejecuta **exactamente el mismo código base** desplegado con su propio Perfil de Instancia (branding propio, velocidades balanceadas y sin hacks en el core).
  - Cualquier mejora mecánica creada para el servidor oficial debe entrar como capacidad configurable o Universe Pack reutilizable por la comunidad.

---

## 3. Ciclo de Vida del Universo

| Modo | Estado | Descripción |
| --- | --- | --- |
| **Universo Continuo** | **`[Canon Objetivo — v1]`** | Modo base canónico (estilo *OGame*). El servidor no se cierra: la competición gira en torno a ranking global y de alianzas, guerras diplomáticas, control de Santuarios y Bastiones de Reino, y eventos periódicos de Titanes Mundiales. |
| **Temporada con Victoria** | **`[Canon Objetivo — Backlog Arquitectónico]`** | Rondas con duración acotada y condición de cierre (Maravilla de Alianza, Titán Supremo o Dominio de Reinos). El motor reserva campos de modo/fechas en `server_config` para soportarlo en el futuro sin romper esquema. |

---

## 4. Modelo Territorial y de Conquista

El equilibrio entre proteger semanas de progreso y ofrecer guerras memorables en el mapa se fija mediante tres capas distintas:

1. **Polis Personales (Capital y Colonias) — INCONQUISTABLES (Ley de Hierro #4):**
   - Ningún jugador ni alianza puede borrar ni arrebatar la capital ni las colonias de otro jugador.
   - Sí pueden ser **espiadas**, **bloqueadas/combatidas** (destruyendo sus flotas y defensas) y **saqueadas** (únicamente los recursos por encima de la fracción protegida del `WAREHOUSE`).
2. **Territorios Estratégicos PvP — CONQUISTABLES:**
   - **Santuarios Sagrados (`SACRED_SHRINE`):** 3–5 por reino. Se capturan y defienden con guarnición. Mientras un jugador o alianza los controla, otorgan Fe extra y un buff regional real. Perder uno duele y genera revancha, pero no expulsa a nadie del servidor.
   - **Bastiones de Reino (`REALM_BASTION`):** 1 gran fortaleza central por reino. Diseñada para sostenerse en equipo (**SAC** de alianza). Otorga el título de **Hegemón del Reino** y una bonificación global a la alianza controladora.
3. **POIs PvE Rotativos:**
   - **Campamentos Bárbaros (`BARBARIAN_CAMP`)**, **Guaridas de Monstruos (`MONSTER_LAIR`)** y **Ruinas Antiguas (`ANCIENT_RUINS`)**, con reaparición determinista para alimentar la acción constante en el mapa.

---

## 5. Bucle de Sesión de 5 Minutos

Delos Project **nunca** debe ser un juego donde el jugador entra, ve un temporizador de 4 horas y cierra la pestaña. Cuando no hay obras disponibles o faltan recursos, el jugador siempre tiene acciones jugables:

1. **Asaltar un Campamento Bárbaro cercano** para conseguir al momento el empujón de madera, piedra, grano u oro que falta para la siguiente mejora.
2. **Desafiar una Guarida de Monstruos** para obtener `relics`, `ambrosia` y gloria.
3. **Explorar Ruinas Antiguas** (riesgo/recompensa: botines, mercenarios, pistas o emboscadas).
4. **Operar en el Mercado** (cambiar excedentes por oro o mover convoyes entre tus propias polis).
5. **Espiar y leer el mapa / Oráculo** (planear golpes, detectar flotas en tránsito, preparar intercepciones o defender Santuarios).
6. **Gastar Fe en Poderes Divinos** para acelerar una maniobra económica o táctica.
7. **Coordinar en Alianza y Foro** (leer crónicas de batalla, organizar un SAC o contribuir al Titán Mundial).

---

## 6. Monetización Ética y Ley Anti-Pay-to-Win (Ley de Hierro #3)

Delos Project separa de forma absoluta el **dinero real / prestigio cosmético** del **poder jugable**:

| Recurso / Moneda | Origen | Usos permitidos | Usos **PROHIBIDOS** |
| --- | --- | --- | --- |
| **`ambrosia`** (Nivel cuenta) | Ganable in-game (POIs, Santuarios, logros, Titanes). En servidores oficiales, opcionalmente adquirible como apoyo/tienda cosmética (desactivable por instancia). | Cosméticos de prestigio (*flex*): skins de polis/isla en el mapa, marcos de retrato, títulos honoríficos, estandartes de alianza, temas visuales compatibles con `--ds-*`, y **QoL no competitivo** (renombrar polis, archivo extendido de reportes, notas tácticas). | **JAMÁS** comprar recursos físicos, ni `faith`, ni `relics`, ni acelerar obras/investigaciones/flotas, ni añadir ranuras de combate/cola, ni activar escudos pagos, ni otorgar stats de combate. |
| **`wood`, `stone`, `grain`, `gold`** (Nivel polis) | 100% in-game (producción, PvE, saqueo, Mercado). | Edificios, Ciencia, unidades, flotas, defensas, comercio. | Nunca comprables con dinero real ni `ambrosia`. |
| **`faith`** (Nivel polis) | 100% in-game (`TEMPLE`, Santuarios, logros). | Devoción, Unidades Míticas, Poderes Divinos, Rito de Cruce de Reinos. | Nunca comprable con dinero real ni `ambrosia`. |
| **`relics`** (Nivel cuenta) | 100% in-game (Guaridas, Ruinas, Santuarios, Titanes). | Reclutamiento y ascenso de Héroes, mejoras míticas y ritos especiales. | Nunca comprables con dinero real ni `ambrosia`. |

> **Regla de verificación para agentes:** si una propuesta permite convertir `ambrosia` o dinero real en ventaja económica, de tiempo o de combate —directa o indirectamente—, debe rechazarse.
