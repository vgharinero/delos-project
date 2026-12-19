# Delos Project

**An open-source Greek mythology browser strategy game — a modern spiritual successor to XG Proyect, inspired by *SpaceInvasion* and *Age of Mythology*.**

Forge your island polis, swear fealty to an Olympian patron, balance **Workers, Joy, and Faith**, and chart procedurally generated hex archipelagos across six mythic realms — with full **English & Spanish (EN/ES)** localization, mobile-friendly controls, and zero pay-to-win.

---

## The Story Behind Delos Project

Every developer has a spark that got them into software engineering. For me, that spark started as a kid when a friend introduced me to **SpaceInvasion** (a classic *OGame*-style browser strategy game) alongside **Age of Mythology**. Those two games made me realize that computers weren't just machines — they were a way to take worlds that previously only lived in books and movies and turn them into living, interactive experiences.

While exploring *SpaceInvasion*, I stumbled upon **XG Proyect** — an open-source PHP clone framework where anyone, even with almost no coding experience, could spin up their own universe and community forum. I set up XAMPP and MySQL on my home PC, spun up my first server, and proudly sent the URL to my friends... except the URL I sent them was `localhost`. (What happens to modern vibe coders today happened to me as a kid trying to build my first game!)

Years later, as a software engineer, I tried twice to rebuild that dream from scratch — first with *Gravity Zero* (a faithful dark-space homage) and then with *Titanomakhia* (where Greek mythology, Olympian realms, and the Workers/Joy/Faith constraints were born). Life got busy, and both repositories remained unfinished stepping stones.

**Delos Project** is the synthesis of all of it: a clean, public, open-source rebuild designed to actually be playable, self-hostable in seconds, and ready to grow with all the features I wished I could have added back in my XG Proyect days.

---

## Key Features (Milestone 1)

- **Procedural Hex Archipelagos:** Deterministic island maps generated with `alea` + `simplex-noise` across 6 divine realms (*Mount Olympus*, *Atlantis*, *Tartarus*, *Celestial Sky*, *Elysian Fields*, and *Garden of Hesperides*) with pan, zoom, distance & transit calculators, and PvE landmarks.
- **Asymmetric Olympian Patrons:** Choose **Zeus**, **Poseidon**, **Hades**, **Hera**, **Demeter**, or **Hestia** at signup — each bound to a realm with distinct economic, construction, storage, and naval bonuses.
- **Workers, Joy & Faith Economy:** Outgrow flat "energy" bars. Balance labor demand (`Workers`), civic happiness (`Joy`, granting up to +20% bonus output or -30% penalty), and temple devotion (`Faith`).
- **XG Proyect-Style First-Run Wizard (`/install`) & Admin Console (`/admin`):** Configure universe name, randomize map seeds with a live hex preview, enable Night Truce hours, and switch between **Classic (1x)**, **Heroic (5x)**, **Titan (25x)**, and **Crazy (100x)** server presets live.
- **Zero-Cron Deterministic Engine:** Resource accrual and building queues are lazily and deterministically evaluated on request using sub-integer fraction tracking — meaning **$0/month** serverless hosting is completely viable without paid background workers.
- **Bilingual UI (EN / ES):** Built-in `next-intl` localization across every screen, building, deity, and map inspector.
- **Mobile-Ready Strategy HUD:** Responsive top resource telemetry, bottom mobile navigation bar, and touch-friendly hex canvas.

---

## Tech Stack

- **Framework:** Next.js (App Router, Standalone output), React 19, TypeScript (strict)
- **Styling:** Tailwind CSS v4 (Aegean obsidian, bronze & marble strategy theme)
- **Database:** Drizzle ORM + **Dual Driver** (`pg` PostgreSQL for Docker/Cloud, or embedded `@electric-sql/pglite` for zero-config local dev)
- **i18n:** `next-intl` (English & Spanish)
- **Map Generation:** `alea` + `simplex-noise` + high-DPI HTML5 Canvas
- **Testing:** Vitest

---

## Quickstart

### 1. Local Development (Zero Config — No MySQL/XAMPP Required)

Embedded **PGlite** runs Postgres right inside `.data/delos-db` with zero external database setup:

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) — you will be greeted by the **Universe Setup Wizard (`/install`)**.

---

### 2. Self-Hosting with Docker (No more sending `localhost` unless you mean it!)

```bash
docker compose up -d --build
```

Then open [http://localhost:3000/install](http://localhost:3000/install) to name your universe, pick a speed preset (or go full **100x Crazy Server**), and create your Founder account.

---

### 3. Free ($0/month) Public Hosting

Because Delos Project uses lazy deterministic simulation rather than constant cron loops, you can host a public universe for **$0/month**:

1. Create a free PostgreSQL database on **Neon** or **Supabase**.
2. Deploy this repository to **Vercel** (Hobby tier) with `DATABASE_URL` set in Project Environment Variables.
3. Optional: set `SETUP_TOKEN` in your environment variables so only you can run `/install`. Visit `/install` once to initialize tables, seed all 6 realms, and claim your Founder account — `/install` then locks permanently and `/` becomes your public Game Portal.

---

## Scripts

```bash
pnpm dev        # Start Next.js dev server
pnpm build      # Production standalone build
pnpm typecheck  # TypeScript check (tsc --noEmit)
pnpm lint       # ESLint check
pnpm test       # Run Vitest unit test suite
```

---

## Roadmap

- **Milestone 1 (Complete):** Setup Wizard, Live Admin Console, Dual Postgres/PGlite DB, Auth, EN/ES i18n, Lazy Resource & Queue Engine, Workers/Joy/Faith Economy, Procedural 6-Realm Hex Archipelago Map.
- **Milestone 2 (Next):** Hoplite & Mythic Unit recruitment, Trireme Fleets, Live Naval Transit, PvE Monster Lair / Barbarian Camp / Ancient Ruins Expeditions, PvP Battles & Shareable Combat Reports.
- **Milestone 3:** Alliances with **Markdown** pages (a modern nod to HTML alliance pages), Built-in Community Forum (linked directly to battle reports), Divine Powers powered by Faith, and World Titan Boss events.

---

## License

MIT
