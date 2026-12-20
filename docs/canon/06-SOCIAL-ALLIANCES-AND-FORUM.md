# 06 — Social: Alianzas, Mercado, Foro y Eventos Mundiales

> Estado general: **`[Canon Objetivo]`**. La navegación de `GameShell` ya reserva los destinos `Alianza` y `Foro`.

---

## 1. Alianzas

Homenaje moderno a las grandes comunidades de **XG Proyect / SpaceInvasion**:

- **Identidad y Gestión:** nombre, etiqueta (`TAG`), emblema/estandarte (skins opcionales con `ambrosia`), fundador y **rangos con permisos granulares** (reclutar, moderar foro interno, editar portada, lanzar/aceptar SAC, declarar diplomacia).
- **Página Pública en Markdown Sanitizado:** versión moderna y segura de las clásicas páginas HTML de alianza.
  - **Ley de seguridad:** prohibido renderizar HTML crudo o scripts. Todo Markdown pasa por un parser/sanitizador estricto (XSS-safe) antes de mostrarse.
- **Diplomacia Formal:**
  - `ALLY` (Aliado — habilita SAC defensivo/ofensivo conjunto).
  - `NAP` (Pacto de No Agresión — aviso explícito antes de atacar).
  - `WAR` (Guerra declarada — desactiva/amplía límites anti-bashing según `server_config`, con marcador de bajas en Foro).
- **SAC (Ataque y Defensa Conjunta):** varios miembros coordinan expediciones hacia el mismo objetivo (`REALM_BASTION`, `SACRED_SHRINE` o polis aliada) compartiendo ventana de impacto.
- **Tesorería y Metas de Alianza:** contribuciones opcionales de recursos para sostener campañas de Bastión y metas colectivas de la alianza (jamás alimentadas con `ambrosia` ni dinero real).

---

## 2. Mercado y Comercio (`MARKET`, Era II+)

- **Ofertas P2P con Custodia (*Escrow*):**
  - Al publicar una oferta, los recursos quedan reservados atómicamente en custodia (no saqueables mientras esperan, hasta un límite/tope anti-escondite).
  - Al aceptarse, los recursos viajan físicamente en **convoyes/barcos mercantes** por el mapa (pueden tardar según distancia entre islas/reinos).
- **Envíos entre tus propias polis:** transporte interno directo (por tierra en la misma isla o barco entre islas).
- **Mercader NPC de emergencia:** tasa fija desfavorable (ej. `3:1` o `2.5:1`) con límite diario por nivel de `MARKET` para evitar bloqueos cuando no hay jugadores activos (especialmente en servidores pequeños self-hosted).
- **Regla Anti-Pushing (Ley competitiva):**
  - Bandas de ratio permitidas en ofertas P2P (ej. `0.5`–`2.0`, configurable en `/admin`).
  - Detección y tope de envíos unidireccionales gratuitos desde cuentas de menor puntuación hacia cuentas de mayor puntuación (evita granjas de multicuentas).

---

## 3. Foro Integrado y Crónicas

Diseñado para devolver el alma social de **XG Proyect** sin obligar a salir del juego:

- **Categorías canónicas:**
  1. **Anuncios del Universo** (solo `ADMIN` / moderadores).
  2. **Diplomacia y Guerras** (declaraciones, tratados, pactos).
  3. **Salón de Batallas** (reportes destacados, gestas de alianza).
  4. **Mercado y Rutas** (peticiones de comercio a escala).
  5. **Taberna / Off-topic** (vida comunitaria).
  - Además, **Tablón Privado de Alianza** visible únicamente para miembros.
- **Embeds Nativos (tokens seguros):**
  - **`[[report:ID]]`**: renderiza una tarjeta interactiva del **Reporte de Combate** (un clic en *"Publicar en Foro"* desde cualquier reporte).
  - **`[[coord:Reino:Isla:q,r]]`**: enlace clicable que abre directamente el mapa centrado en esa coordenada.
- **Moderación:** herramientas de fijar, cerrar, editar/ocultar y suspender cuentas infractoras reservadas a `ADMIN` y moderadores designados en el perfil de instancia.

---

## 4. Eventos de Titán Mundial (*Zero-Cron*)

- **Ciclo determinista:** basado en `server_config` y calendario UTC (sin workers externos):
  1. **Anuncio:** aparece un **Titán Mundial** (ej. Cronos, Tifón, Atlas) en un hex especial del mapa con fecha `startsAt` y `endsAt`.
  2. **Asedio global:** jugadores y alianzas envían expediciones (Era IV recomendada; menores eras pueden aportar daño reducido o apoyo).
  3. **Cierre perezoso:** el primer request tras `endsAt` (o al agotar HP) congela el marcador de **daño individual y por alianza**.
  4. **Reparto idempotente:** recompensas de **`relics`**, **`ambrosia`**, recursos y títulos honoríficos (protegidas con clave única para impedir doble cobro).

---

## 5. Backlog Arquitectónico — Modo Temporada con Victoria

Cuando se implemente en el futuro (no requerido en v1):
- Activado únicamente si la instancia elige modo `SEASON` en `/install`.
- Posibles condiciones de cierre: **Construcción de Maravilla de Alianza**, **Derrota del Titán Supremo** o **Dominio de X Bastiones de Reino**.
- Al cerrar, el servidor congela un **Salón de la Fama** histórico (exportable/consultable) antes de abrir una nueva ronda.
