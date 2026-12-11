# Street Marker (web prototype)

Highlights the streets you've driven, like running a marker over a map, so you
can see at a glance which parts of a neighborhood you've already covered.

## Using it
- **Start / Stop** (big round button) – records your GPS track; driven streets glow cyan.
- **Follow** – tap on to jump to where you are and keep you centered (recording or not); tap again, or drag the map, to stop. Location only works over https (the live site), not a plain http address on your Wi-Fi.
- **Area** – tap the corners of the area you plan to cover, tap **Done**, and name it. The
  area is outlined and everything outside it is dimmed. Tap another area to switch to it.
- **⋯** – show or delete the current area, mark a street by hand (e.g. routes from before you
  had the app), undo the last line, export/import a GeoJSON backup (streets and areas), clear everything.

Everything is saved in the browser on your device (localStorage).

## Running it
Geolocation only works over **HTTPS** (or `localhost`). Easiest options:
- Live at https://streets.ejectorseat.co, a Cloudflare Worker serving the static files (see `wrangler.jsonc`; `.assetsignore` keeps docs out). Deploy with `npx wrangler deploy`.
- Locally: `npx serve .` and open `http://localhost:3000`.

### Installing on a phone
It's a progressive web app (PWA), so it can be added to the home screen from the browser and then
opens full screen with no browser bars. It needs HTTPS (the live site) to install and to use
location. The installed app keeps its own data, separate from the browser; use Export/Import backup
to move it.

## Known limits of the web version
- **Keep the screen on and the app in front.** Browsers stop GPS when the phone
  locks or you switch apps. The app requests a screen wake lock to help. Mount the phone.
- Lines follow raw GPS, not snapped to roads. Noisy points (accuracy worse than about 115 ft)
  are skipped.
- The map is MapLibre GL with OpenFreeMap's free "dark" style (OpenStreetMap data, no API
  key or account). It needs a data connection to load map tiles. Apple Maps on the web (MapKit JS) needs a paid Apple
  Developer token, so it's left for the native version.

## Path to a native iOS app
A SwiftUI + MapKit version would add real Apple Maps, background location
(recording while locked), and snap-to-road. The storage format (lines of lat/lng) carries over.
