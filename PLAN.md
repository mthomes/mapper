# Street Marker — plan for the next version

Context for whoever (human or Claude) picks this up next.

## Who it's for
My wife goes "junking" during the city's spring/fall bulk-trash pickup weeks: people put
big items on the curb (kids' play sets, bikes, furniture) and she picks them up, cleans
them, and resells them. The city runs pickup by **region**, each on different dates, with
borders set by streets and landmarks (rivers, etc.). It's a fun tool, not a business product.

## What exists today
A static web app (`index.html`, `app.js`, `style.css`), hosted on GitHub Pages from
branch `claude/street-tracking-map-app-vy9nd1`:
- Leaflet + OpenStreetMap tiles
- GPS tracking draws a thick yellow "highlighter" line along driven streets
- Manual **Draw** mode (tap along a street to mark it)
- Undo, clear, GeoJSON export/import
- Data lives in browser `localStorage` on the device
- Known limit: browser GPS stops when the screen locks (wake lock keeps the screen on)

## Problems to solve
1. **"Which streets have I covered?"** — covered streets should be obvious at a glance.
2. **"Where was I?"** — after driving home to unload a full car, get back to where she left off.
3. **"Saw it, no room"** — quickly pin an item to come back for, ideally with a photo.
4. **"Stay in the zone"** — plan the region's borders ahead of time and see when she's outside them.

## Features to build
- **Quick pin while driving**: one big button → camera opens → snap → pinned at the current
  location → done. Optional note added later. Big tap targets, minimal steps.
- **Pin types/markers**: e.g. "come back for this", "picked up", "maybe", with different
  icons/colors. Mark a pin as done.
- **Photos on pins**: store on the device (IndexedDB rather than localStorage, because of size).
  Shrink images before saving.
- **"Where I left off"**: remember the last tracked position/time and have a button that
  centers on it and opens directions in Apple/Google Maps.
- **Regions**: draw a polygon border ahead of time (tap the corners), name it, add dates.
  Show the active region highlighted and dim everything outside it. Warn when she leaves it.
  Ideally show how much of the region has been covered.
- **Color by age** (nice to have): fade older tracks, since curbs change after pickup day.
- Keep everything **on the device** — no accounts, no cloud backend. Export/import is the backup.

## Open questions
- Keep it as a web app (PWA) or move to native iOS (SwiftUI + MapKit) for background
  location while locked and real Apple Maps? Try the web app with the features above first.
- Snapping tracks to the real street network (OSRM/Valhalla map matching) — optional.

## Design inspiration
- **TRACE Walks** (iPhone, https://apps.apple.com/app/id6818195985) — the look we like.
  Its App Store listing describes streets that brighten as you cover them and turn **gold**
  once finished, with progress shown per neighborhood. Ideas to borrow:
  - streets glow as you drive them; a fully covered street turns gold
  - a "% of this region covered" meter, so finishing a region feels rewarding
  - a darker, muted base map so the glowing streets stand out
  (Its badges, streaks and friends features don't matter here.)
- Streets: Track My Walk, NewRoads (fog-of-war) — same idea, less appealing visually.
- Nobody targets bulk-trash junking: pins with photos, regions, and "where I left off"
  are what make this one different.
