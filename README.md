# NIGEHBAN نگہبان

**A free, open-source watchman. It follows what is happening on Earth and answers everyday questions about safety, weather, money, travel and faith.**

![Licence: MIT](https://img.shields.io/badge/licence-MIT-1f9a68) ![Node.js 22+](https://img.shields.io/badge/node-22%2B-1f9a68) ![Dependencies: 0](https://img.shields.io/badge/npm%20dependencies-0-1f9a68) ![Tools: 37](https://img.shields.io/badge/tools-37-e9b949)

![The 3D globe with the travel times of a tsunami, worked out by the app for a magnitude 8.1 earthquake off Pasni](docs/images/globe-tsunami.jpg)

*A what-if earthquake of magnitude 8.1 off the Makran coast. The app works out the chance of a tsunami and when it would reach each city.*

Good public data exists for almost every risk we live with: satellites, seismometers, weather models, ship and aircraft signals. Most of it is written for experts or sold in separate products. NIGEHBAN ("watchman" in Urdu) brings it into one app that runs on your own computer, in plain words, and tells you how far each answer can be trusted.

- **37 tools, each built around one question.** Is this message a scam? Is this a safe place to build? When should I water the wheat? Can the boat go out tomorrow?
- **A live map and 3D globe** with earthquakes, disaster alerts, aircraft, ships, satellites, weather and news, ranked by how serious they are.
- **An assistant in English, Roman Urdu and Urdu** that runs on your device and needs no AI service.
- **Private by design.** No account, no adverts, no tracking. The text of a message you check for scams never leaves your device.
- **Useful offline.** Scam check, first aid and disaster guides, prayer times, Qibla and moon sighting work without internet.
- **Honest.** Every answer has a "How sure is this?" section with the method, the test result and the limits.

![Four tools on a phone: earthquake steps in Urdu, prayer times, a scam check and the new moon](docs/images/phone-tools.jpg)

## Quick start

You need [Node.js 22](https://nodejs.org) or newer. There is nothing to install: the project has no npm dependencies.

```bash
git clone https://github.com/OmarRashid31122005/nigehban.git
cd nigehban
npm start
```

Open http://localhost:8080. On Windows you can also double-click `start-windows.bat`.

| Command | What it does |
|---|---|
| `npm start` | starts the app |
| `npm test` | runs the automatic tests |
| `npm run check` | tries every data source and tool from your network (3 to 6 minutes) |
| `npm run demo-offline` | runs the app on made-up data, every item marked TEST |

No key is needed. A few optional free keys add more layers, see [Settings](docs/REFERENCE.md#settings).

## The 37 tools

| Group | Questions |
|---|---|
| Home and family | Is this a safe place to live or build? · Is this message or link a scam? · Is this news true? · Is it healthy to be outside today? · What should I do right now? (19 first-aid and disaster guides in three languages, also offline) |
| Farm | When and how much should I irrigate? · When can I spray? · What will the weather do to my crop? · How healthy is my field from space? · Is this a drought? · Are my animals in heat stress? |
| Solar and backup power | What will solar panels give me? · Which battery and inverter do I need? |
| Sea | Is it safe to go to sea? (waves, wind, tides) · Could this earthquake send a tsunami, and when would it arrive? · What are the ships here doing? |
| Air and drones | Can I fly my drone? · Airport weather in plain words · What is flying over me? |
| Work, sport, events | Is it too hot to work or train outside? · Best time for concrete, paint, harvest, laundry, a picnic · What is the weather usually like on that date? |
| Travel | Is the road trip safe? · Is it safe to travel to this country? |
| Business, insurance, aid | Are all my branches, suppliers or staff safe? (up to 200 places at once) · What really happened there on that day? · How many people live there? · Is the internet cut somewhere? · Which forecast is right for my city? |
| News and proof | What is breaking before it is big? · When was this photo or video taken? · What changed here, seen from space? |
| Faith and sky | Prayer times and Qibla · Will the new moon be seen? · What can I see in the sky tonight? |
| Connect and build | Alerts to Telegram, Discord, Slack or any web address · Free API, RSS, GeoJSON, CAP, calendar feeds and a live list for your own website |

Every result can be printed, shared as a link and, where it makes sense, shown on the map, downloaded as a table or turned into an alert on your phone, Telegram, Discord or Slack.

## How well does it work?

Measured on data the tools had not seen before, with the weak points included:

| Tool | Test on data it had not seen | Result |
|---|---|---|
| Scam messages | 320 tricky messages collected by other people | 84% found, 20% false alarms; at "very likely" 47% found, 3% false |
| Scam links | 118,000 links with new domains | 77% found at 1% false alarms |
| Tsunami arrival | half of 3,411 recorded arrivals since 1952 | typical error 11 min in the first hour, 15 min for 1 to 3 hours |
| Strong shaking in coming years | 4,442 cities, 2013 to 2023 | 859 cities expected, 736 happened; adjusted afterwards |
| Fishing or not | ships labelled by experts | 85% of fishing found, 3% of cargo ships flagged |
| Solar output | 11 real roofs, one year | 9 of 11 within 3%, two gave 16% and 28% less than computed |
| Assistant | 113 sentences in roundabout words | 65% right at once, 83% with one tap |

The methods, the full results and the ideas that were tried and rejected are in [docs/ALGORITHMS.md](docs/ALGORITHMS.md). Forecasts are stored before the outcome is known and graded afterwards, see [docs/VALIDATION.md](docs/VALIDATION.md).

## How it is built

```
browser (public/)                          server (server/, Node.js, no packages)
 ├─ 2D map and 3D globe ── /api/* ───────► ├─ reads 25+ public feeds, keeps them in a cache
 ├─ 37 tools, formulas shared with server  ├─ watches in the background and sends alerts
 ├─ assistant and its language model       ├─ hazard, sea, ship and weather history engines
 └─ works offline as an installed app      └─ rate limits, private-address guard
```

- **Plain JavaScript on both sides.** No framework and no build step.
- **One set of formulas.** The science in `public/js/calc` and `public/js/science.js` is made of small functions used by both the browser and the server, and checked against reference values.
- **Small models trained for the job.** The language model of the assistant and the scam detector together are about 1.5 MB. The training scripts are in [`research/`](research).
- **An open interface.** REST, RSS, GeoJSON, CAP and calendar feeds, with a description at `/api/openapi.json`.

## Limits

NIGEHBAN gives estimates from public data. It is **not an official warning service**. In danger, follow your local authority. "No warning sign found" in the scam check does not mean a message is safe. The complete list of limits is in the [reference](docs/REFERENCE.md#limits-you-should-know).

## Documentation

| Document | Content |
|---|---|
| [Reference](docs/REFERENCE.md) | map layers, settings, hosting, source files, API, limits |
| [Algorithms](docs/ALGORITHMS.md) | the method and the test behind every number |
| [Validation](docs/VALIDATION.md) | how forecasts are recorded and graded |
| [Notices](docs/NOTICES.md) | data sources and their licences |

## Licence

The code is released under the [MIT licence](LICENSE). Data belongs to its providers and keeps their terms, listed in [docs/NOTICES.md](docs/NOTICES.md); some of them, such as Open-Meteo and OpenSanctions, are free for non-commercial use only.

## Author

**Omar Rashid**, final-year Computer Systems Engineering student at NED University of Engineering and Technology, Karachi · [LinkedIn](https://www.linkedin.com/in/omar-rashid-012771300)

Questions, corrections and ideas are welcome in the [issues](https://github.com/OmarRashid31122005/nigehban/issues).
