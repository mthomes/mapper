# Street Marker (web prototype)

Highlights the streets you've driven, like running a marker over a map, so you
can see at a glance which parts of a neighborhood you've already covered.

## Using it
- **Start / Stop** (big round button) – records your GPS track; driven streets glow cyan.
- **Locate** – jumps to where you are and keeps you centered (the arrow fills in). Dragging the map stops following; tap it again to snap back. Location only works over https (GitHub Pages), not a plain http address on your Wi-Fi.
- **Area** – tap the corners of the area you plan to cover, tap **Done**, and name it. The
  area is outlined and everything outside it is dimmed. Tap another area to switch to it.
- **⋯** – show or delete the current area, mark a street by hand (e.g. routes from before you
  had the app), undo the last line, export/import a GeoJSON backup (streets and areas), clear everything.

Everything is saved in the browser on your device (localStorage).

## Running it
Geolocation only works over **HTTPS** (or `localhost`). Easiest options:
- Enable GitHub Pages on this repo (Settings → Pages → deploy from branch), then open the URL on your phone.
- Locally: `npx serve .` and open `http://localhost:3000`.

### Installing on a phone
It's a progressive web app (PWA): once installed it opens full screen from its own icon,
with no browser bars, and works with no signal (map areas you've already viewed stay cached).
- **iPhone (Safari):** Share → **Add to Home Screen**.
- **Android (Chrome):** menu ⋮ → **Install app**.
- Or in the app: ⋯ → **Install on this phone**, which shows these steps (or the Android prompt).

Install before using it for real: the installed app keeps its own copy of streets and areas,
separate from the browser. Use Export/Import backup to move data between them.
Installing needs HTTPS (the GitHub Pages URL); a plain `http://192.168…` address won't install.

## Known limits of the web version
- **Keep the screen on and the app in front.** Browsers stop GPS when the phone
  locks or you switch apps. The app requests a screen wake lock to help. Mount the phone.
- Lines follow raw GPS, not snapped to roads. Noisy points (accuracy worse than 35 m)
  are skipped.
- The map is MapLibre GL with OpenFreeMap's free "dark" style (OpenStreetMap data, no API
  key or account). It needs a data connection to load map tiles. Apple Maps on the web (MapKit JS) needs a paid Apple
  Developer token, so it's left for the native version.

## Path to a native iOS app
A SwiftUI + MapKit version would add real Apple Maps, background location
(recording while locked), and snap-to-road. The storage format (lines of lat/lng) carries over.
