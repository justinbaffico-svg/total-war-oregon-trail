# Total War: Oregon Trail

**Play it: https://total-war-oregon-trail.baffico.me**

A post-apocalyptic grand strategy game set in the American West. One Tuesday in April 2031 every server went down at once. Nobody could remember their passwords. Society lasted eleven days.

![Title](docs/img/title.jpg)

Pick a faction, name your wagon party, conquer the West on a turn-based 3D map built from real elevation and satellite data, then fight the battles in real time and jump into the boots of any officer.

| | |
|---|---|
| ![Map](docs/img/map.jpg) | ![Siege](docs/img/siege.jpg) |
| ![Hero mode](docs/img/hero.jpg) | ![Event](docs/img/event.jpg) |

## What is in it

- **8 playable factions:** Mormons, the CHAZ, Suburban Dads, Blue-Hair Portland, Tech Bros, Montana, Colorado, Las Vegas. Plus Idaho, the State of Jefferson, a possibly fictional Wyoming, and a horde that comes out of the Nevada desert every August.
- **86 units**, from Funeral Potato Guard to Zero-Turn Lancers to a Legion of Elvises.
- **Campaign:** 52 regions, economy, research, diplomacy, sieges, agents, seasons, faction meters and powers.
- **Battles:** formations, morale, flanking, walls, engines, weather. Press **F** to take command in third person.
- **The Trail:** 101 events, river crossings, hunting, dysentery, and tombstones you write yourself.
- **Online:** 1v1 battles with room codes or ranked quick match, a daily challenge, and leaderboards.
- **Switch device:** link a phone and a computer with a QR code and carry one campaign back and forth. No account.

All models, art, music and sound are generated in code. There are no asset files except the map data.

## Run it

```bash
npm install
npm run dev                      # game only, http://localhost:5173
npm run build && npx wrangler dev  # game + online backend
npm test
```

## Deploy

```bash
npm run deploy   # typecheck, tests, build, wrangler deploy
```

Cloudflare Worker with static assets and four Durable Objects (`Room`, `Lobby`, `Board`, `Vault`). No secrets, no external database.

## Layout

| Path | What |
|---|---|
| `docs/DESIGN.md` | Design brief, conventions, module contracts |
| `src/core/types.ts` | Shared contracts |
| `src/data/` | Factions, units, regions, buildings, tech. Edit here to rebalance or rewrite jokes |
| `src/campaign/` `src/battle/` | `sim/` is headless and tested, `view/` is Three.js |
| `src/models/` `src/portraits/` `src/audio/` | Procedural 3D, 2D and sound |
| `src/oregon/` | Trail events and minigames |
| `src/net/` `src/online/` `server/` | Multiplayer, leaderboards, and saves shared between linked devices (`net/cloud.ts`, `server/vault.ts`) |
| `tools/build-geo.py` | Rebuilds the map from public-domain data |

## Credits

Map data: NASA Blue Marble Next Generation, Natural Earth, Mapzen Terrain Tiles on AWS. Fonts: National Park, Overpass, VT323 (OFL).

An unofficial fan parody. Not affiliated with any game publisher, church, zone, HOA, or potato.
