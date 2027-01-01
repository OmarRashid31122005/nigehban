# Notices for data shipped with the app

| File | Made from | Terms |
|---|---|---|
| `server/data/cities.json` | GeoNames | CC BY 4.0, https://www.geonames.org |
| `server/data/countries.json`, `centroids.json`, areas and Urdu names in `names.json` | Natural Earth; population from the World Bank (2025) | public domain, https://www.naturalearthdata.com; CC BY 4.0 |
| `server/data/infra.json` | Global Power Plant Database (WRI), Natural Earth, a list of nuclear reactors | CC BY 4.0, public domain, ODbL |
| `server/data/quakes.bin` | USGS earthquake catalogue, 2000 to 2023 | public domain |
| `server/data/risk.json` | USGS PAGER fatality rates, NOAA significant earthquakes | CC0, public domain |
| `public/data/nlu.bin`, `public/js/langid.js` | learned from Amazon MASSIVE 1.1, CLINC150, the Roman Urdu Data Set (UCI, Zareen Sharf) and our own patterns | CC BY 4.0, CC BY 3.0, CC BY 4.0 |
| `server/data/words.txt` | SCOWL, MASSIVE, CLINC150, Roman Urdu Data Set | see below, CC BY |

## Added in version 3.0: files shipped with the app

| File | Made from | Terms |
|---|---|---|
| `public/data/guard.bin` | learned from IMC25 (reported scam SMS), SMS Phishing Dataset for Machine Learning (Mendeley Data), Muhafiz AI (Pakistani examples), MASSIVE, CLINC150, Roman Urdu Data Set, Phishing.Database, lists of popular sites, Citizen Lab test lists (examples of honest sites) | CC BY 4.0, CC BY 4.0, MIT, CC BY 4.0, CC BY 3.0, CC BY 4.0, MIT, CC BY-NC-SA 4.0 |
| `server/data/popular.bin` | lists of popular sites, stored as fingerprints | facts |
| `server/data/fishing.json` | learned from the labelled tracks of Global Fishing Watch and from Danish Maritime Authority AIS | CC BY 4.0, open data |
| `server/data/hazard.bin` | USGS earthquake catalogue | public domain |
| `server/data/people.gz` | Gridded Population of the World v4 (CIESIN, Columbia University), World Bank population figures | CC BY 4.0 |
| `server/data/sea.gz` | ETOPO5 sea floor (NOAA) | public domain |
| `server/data/cyclones.json.gz` | IBTrACS (NOAA) | public domain |
| `server/data/volcanoes.json` | Global Volcanism Program, Smithsonian Institution | cite the source, https://volcano.si.edu |
| `server/data/tides.json` | NOAA tide stations; TICON-4 (Hart-Davis and others), through the Neaps tide database | public domain, CC BY 4.0 |
| `server/vendor/tide-predictor.js` | Neaps | MIT, `docs/licences/mit-neaps.txt` |
| `public/vendor/astronomy.min.js` | Astronomy Engine, Don Cross | MIT, text inside the file |
| `public/js/calc/heat.js` | method and structure of the WBGT program of J. C. Liljegren | `docs/licences/wbgt-liljegren.txt` |

This product includes software produced by UChicago Argonne, LLC under Contract No. DE-AC02-06CH11357 with the Department of Energy.

## Live sources of the Solve tools

| Source | Used for | Terms |
|---|---|---|
| Open-Meteo (weather models of ECMWF, NOAA, DWD and others) | forecasts, weather since 1991, sea state, river flow, climate | CC BY 4.0, free for non-commercial use |
| Copernicus: ERA5, CAMS, GloFAS, Sentinel-2, height model | past weather, air, rivers, field pictures, slope | contains modified Copernicus service information, free with credit |
| Earth Search (Element 84), Sentinel-2 on AWS | finding field pictures | free with credit |
| NASA GIBS | then-and-now pictures | free, credit NASA EOSDIS GIBS |
| OpenStreetMap, OSRM demo server | road trips | ODbL; the demo server is for light use |
| AviationWeather.gov (NOAA) | airport weather | public domain |
| IODA, Georgia Institute of Technology | internet cuts | free with credit |
| GOV.UK, Government of Canada | travel advice | Open Government Licences |
| WHO Disease Outbreak News | outbreaks | CC BY-NC-SA 3.0 IGO; short notice with link |
| Phishing.Database | daily scam-site list | MIT |
| RDAP registries | age of a domain | facts |

Data used only for tests: UNISOLAR (S. Wimalaratne and others, 2022), tsunami records of NOAA, AsHNEE news labels (TakeLab, MIT), OpenPhish community feed, pvlib, SciPy, adhan, rasterio, pyproj.

First-aid guides are our own short wording of public advice from the Red Cross and Red Crescent, the WHO and disaster agencies.

## SCOWL

Copyright 2000-2016 by Kevin Atkinson

Permission to use, copy, modify, distribute and sell these word lists, the associated scripts, the output created from the scripts, and its documentation for any purpose is hereby granted without fee, provided that the above copyright notice appears in all copies and that both that copyright notice and this permission notice appear in supporting documentation. Kevin Atkinson makes no representations about the suitability of this array for any purpose. It is provided "as is" without express or implied warranty.
