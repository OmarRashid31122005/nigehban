# Reference

Everything that is too long for the front page: map layers, settings, hosting, the API and the limits of each part.

## What it watches

| Group | Layers and panels |
|---|---|
| Hazards | Earthquakes (USGS), disaster alerts with red/orange/green levels (GDACS), natural events and storm tracks (NASA EONET), active fires (NASA FIRMS, free key) |
| Air | Live aircraft near the view (adsb.lol / airplanes.live), military aircraft worldwide, all aircraft on Earth (OpenSky), emergency squawk alerts (7500/7600/7700) |
| Space | Satellites moving in real time from CelesTrak orbits (ISS with ground track, Starlink, GPS, Galileo, GLONASS, BeiDou, weather, geostationary, military…), upcoming launches, NOAA space weather (Kp, R/S/G scales), people in space, and the Sun, Moon and planets at their real sky positions on the 3D globe |
| Sea | Live ships via AIS (Open Waters: free, no key) coloured by type, naval vessels highlighted |
| Infrastructure | Submarine cables and landing points (TeleGeography), public live cams |
| Weather | Day/night terminator and sub-solar point, animated rain radar (RainViewer), wind field (Open-Meteo), weather and 5-day forecast for any point |
| Intel | World news (GDELT) pinned on the map, botnet C2 servers (abuse.ch), newest exploited CVEs (CISA KEV), markets (indices, crypto, forex), live TV |
| Tools | Search places / flights / ships / satellites, measure distance (km + nm), pins, GeoJSON export, bookmarks, shareable links, alerts and desktop notifications, passive recon (DNS, RDAP WHOIS, TLS certificate, security headers, IP geolocation) |

### The parts

| Part | What it does |
|---|---|
| **Now** | Combines the feeds into one ranked list of incidents. Every score (0 to 100) is the sum of listed evidence, so you can see why. It also says which sources did not answer. |
| **Assistant** | One bar at the bottom. Type or speak in English, Roman Urdu or Urdu: "Karachi mein halat kaise hain", "What if M7.5 hits Quetta?", "Karachi me aqi kharab ho to batana". Works without any key, with a small language model on your own device. A free AI key adds open conversation. |
| **My places** | Save home, family or office. Checks earthquakes, disaster alerts, air quality, heat, rain, wind and river flow there, and names any check that failed. |
| **Alerts** | Rules in plain words, sent to your phone through the free ntfy app while the server runs. |
| **Impact and what-if** | Estimated shaking, people in cities, power plants, airports, ports and cables for any real or imagined earthquake. |
| **Forecasts that are graded** | Aftershock chances are stored before the outcome is known, then scored against what happened. See `docs/VALIDATION.md`. |
| **GPS interference** | Accuracy reported by aircraft in 15 regions, compared with each aircraft's own record, so faulty units do not raise an alarm. |
| **Unusual ships** | Baltic Sea: ships that go silent while others nearby are still heard, close meetings at sea, impossible jumps. Leads to check, not proof. |
| **Lab** | See the scoreboard of all algorithms, test the forecast yourself on earthquakes since 2024, analyse a region (b-value, unusual months), export every recorded dataset as CSV. |
| **Replay and report** | Slide through the last 7 days. Print or save a situation report. |

It installs as an app (PWA), works on phones, and every view has a shareable URL such as `/?layers=quakes,air,sats&v=24.86,67.01,8&m=3d`.

## Settings

Every core layer, live ships included, works without a key. Optional free keys switch on a few more. Copy `.env.example` to `.env`, fill in what you have and restart.

| Key | Enables | Where to get it (free) |
|---|---|---|
| `FIRMS_MAP_KEY` | Active fires | https://firms.modaps.eosdis.nasa.gov/api/map_key/ |
| `OPENSKY_CLIENT_ID` / `OPENSKY_CLIENT_SECRET` | Global flights every 90 s instead of 15 min | https://opensky-network.org → Account → API client |
| `GEMINI_API_KEY` or `GROQ_API_KEY` | Open conversation with the assistant (can also be pasted in Tools, Setup) | https://aistudio.google.com/apikey or https://console.groq.com/keys |
| `CONTACT_EMAIL` | Polite User-Agent required by OpenStreetMap | your email |

## Put it online, free

### Render (recommended)
1. Fork this repository. Your `.env` file is ignored by git, so keys stay private.
2. On https://render.com: **New → Blueprint**, pick the repository. `render.yaml` sets everything up.
3. In the service's **Environment** tab add your keys (same names as `.env`).
4. Your app is live at `https://nigehban-xxxx.onrender.com`.

The free plan sleeps after 15 minutes without visitors; the first visit after that takes about a minute to wake up. A free uptime pinger (e.g. UptimeRobot hitting `/api/health` every 10 minutes) keeps it awake.

**On a public server, set `ADMIN_TOKEN`.** Alerts and setup are for the owner; from another computer they need this password. The assistant is open to every visitor and uses your AI key, limited to 24 messages a minute per visitor and `AI_DAILY_LIMIT` (500) a day in total. Leave the AI key out if you do not want that. Saved records (`server/data/state`) are lost on hosts without a permanent disk, so run it on your own computer or a small server if you want to collect data for research.

### Any Docker host
```bash
docker build -t nigehban .
docker run -p 8080:8080 --env-file .env nigehban
```

## Source files

* `server/index.js`: HTTP server, static files with gzip and ETags, routing, error handling
* `server/feeds.js`: every data feed, normalised to compact JSON
* `server/engine.js`: background watcher: incidents, impact, GPS, ships, forecast record, alerts
* `server/quakestats.js`, `silence.js`: earthquake history of each area, silent-ship detector
* `server/assistant.js`, `rules.js`, `geo.js`: AI link, alert rules, offline places and infrastructure
* `public/js/science.js`: every formula, as small tested functions
* `public/js/brain.js`, `intent.js`, `nlu.js`, `langid.js`, `dock.js`: assistant tools, language understanding, the bar
* `server/solve/`: the routes of the Solve tools (hazards, weather history, sea, ships, field, scam list, connections)
* `public/js/calc/`: the formulas of the Solve tools, usable in the browser and on the server
* `public/js/solve/`: the pages of the 37 tools
* `research/`: the scripts behind every number in `docs/ALGORITHMS.md` (the app does not need them)
* `public/js/now.js`, `places.js`, `lab.js`, `charts.js`: the side panels
* `server/recon.js`: DNS, RDAP, TLS, headers, IP lookups
* `public/js/layers.js`: every map layer (load, 2D draw, 3D draw)
* `public/js/fast.js`: high-speed canvas renderer (draws 10,000+ points in one pass)
* `public/js/sky.js`: Sun, Moon and planet positions for the 3D globe
* `public/js/globe.js`, `panels.js`, `tools.js`, `main.js`: 3D globe, side panels, tools, start-up

## API

`GET /api/health`, `/api/config`, `/api/quakes?range=hour|day|week`, `/api/gdacs`, `/api/events`, `/api/fires`, `/api/aircraft?lat=&lon=&r=`, `/api/aircraft/military`, `/api/aircraft/global`, `/api/tle?group=stations`, `/api/cables`, `/api/rain`, `/api/wind?pts=lat,lon|lat,lon`, `/api/weather?lat=&lon=`, `/api/news?q=&span=12h`, `/api/cyber`, `/api/markets`, `/api/space`, `/api/geocode?q=`, `/api/recon/{dns,whois,ssl,headers,ip}?q=`, `/api/ships?s=&w=&n=&e=`.

The Solve tools: `/api/s/risk`, `/shaking`, `/people`, `/tsunami`, `/cyclones`, `/hourly`, `/climate`, `/solar`, `/sea`, `/airport`, `/trip`, `/evidence`, `/tuned`, `/field`, `/ships`, `/outages`, `/signals`, `/advice`, `/guard`. Feeds: `/api/feed.rss`, `/api/incidents.geojson`, `/api/cap?id=`, `/api/calendar.ics`. The full description with every parameter is at `/api/openapi.json`, and in the app under Solve, "Use the data in my app or website". A live list for your own page: `<iframe src="https://your-address/embed.html?lat=24.9&lon=67&km=1500">`.

Watching: `/api/incidents`, `/api/incident?id=`, `/api/impact?lat=&lon=&mag=&depth=`, `/api/place?lat=&lon=`, `/api/country?q=`, `/api/gps`, `/api/sea`, `/api/history`, `/api/infra?kind=`, `/api/lab/ledger`, `/api/lab/backtest`, `/api/lab/catalog`, `/api/lab/past?lat=&lon=&r=`. Open with limits: `POST /api/assistant`. `POST /api/s/sites` checks a list of places. For the owner only: `POST /api/watch`, `/api/watch/test`, `/api/setup`, `/api/rules/check`, `/api/outlets`, `/api/s/seas`.

## Notes

* Data belongs to its providers; check each provider's terms before commercial use. Market data is delayed and not investment advice.
* News pins are placed at the country named in the headline, so their location is approximate.
* Aircraft and ship data only include transponders that broadcast publicly.

## Limits you should know

* The tools give estimates from public data. For a house, a loan, a medicine, a flight or a journey, they show where to look; they do not replace an engineer, a doctor, a pilot's briefing or the authorities.
* "No warning sign found" in the scam check does not mean safe. Never give a PIN, a password or a code to anyone who contacts you.
* Open-Meteo is free up to about 600 weighted calls a minute, 5,000 an hour and 10,000 a day, and a first look at a new place needs decades of weather, which counts as many calls. NIGEHBAN waits for the next minute when needed and keeps the long records for a year, so the second look is quick. Expect a handful of new places a day in "Is this a safe place", not hundreds.
* It is not a warning service. For your safety follow PMD, NDMA, USGS or your local authority.
* Shaking is a median from Allen, Wald and Worden (2012) for a point source, with our own correction for deep earthquakes. It can be off by about one level, and more for long faults.
* The chance of deaths is a statistic from past earthquakes, not a count. For decisions use USGS PAGER and local reports.
* People counts cover cities above 15,000 only and come partly from older censuses. Districts inside a larger city are counted once.
* A silent ship is not a guilty ship. A bad GPS reading can have other causes.
* The assistant's AI mode can make mistakes. It is told to use only tool results, and it shows them.
