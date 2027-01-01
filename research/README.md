# Rebuild the contests

These are the working scripts behind `docs/ALGORITHMS.md`. They are short and dense, written to compare methods, not as a library. The app does not need them.

Requirements: Python 3.11 or newer with `numpy scipy pandas scikit-learn`, Node.js 22, Git. Run each script from the folder it is in.

## 1. Get the data (about 1.5 GB)

```bash
cd research
mkdir data data/gh
git clone --depth 1 https://github.com/nadeeshafdo/SeismicDataWorldwide data/gh/SeismicDataWorldwide
git clone --depth 1 https://github.com/AnoushiravanR/noaar data/gh/noaar
git clone --depth 1 https://github.com/CIA-Oceanix/TrAISformer data/gh/TrAISformer
git clone --depth 1 https://github.com/xoolive/traffic data/gh/traffic
git clone --depth 1 https://github.com/clinc/oos-eval data/gh/oos-eval
git clone --depth 1 https://github.com/Smat26/Roman-Urdu-Dataset data/gh/Roman-Urdu-Dataset
npm install all-the-cities wordlist-english
```

* MASSIVE 1.1: download from https://github.com/alexa/massive and place the files so that `data/gh/massive-x/1.1/data/en-US.jsonl` exists.
* USGS PAGER rates: unpack the source package `esi-utils-pager` 1.1.19 from PyPI into `data/pypi/pager/`.
* Natural Earth (only for `place/build.mjs`): five GeoJSON files from https://github.com/nvkelso/natural-earth-vector into `data/ne/`.

## 2. Run

| Study | Order | What you should see |
|---|---|---|
| Aftershocks | `af_prep.py`, `af_fit.py`, `af_local.py`, `af_joint.py`, `af_final.py`, `af_test.py test` | new model 0.1760, version 2.0 0.2177 |
| Aftershocks, the file in the app | `af_test.py deploy`, `af_export.py` | writes `server/data/quakes.bin` |
| Deadly earthquakes | `cities.mjs`, `loss_prep.py`, `loss_final.py`, `loss_test.py`, `loss_export.py` | 10 or more deaths: expected 49.7, seen 56 |
| Shaking | `mmi_check.py`, `mmi_fit.py`, `mmi_deep.py` | 1.330 before, 1.260 after |
| Silent ships | `ais_dma.py`, `sea_test.py` | "likelihood >10": about 1.1 false alarms a day |
| GPS interference | `air_prep.py`, `gps_cmp.py` | version 2.0 false alarm in 0.28 of quiet hours, scan below 9 |
| Moving aircraft | `air_prep.py`, `air_pred.py` | 1955 m to 159 m after 15 s |
| b-value and unusual months | `bval.py`, `stat_check.py` | |
| Assistant | in `nlu`: `build.mjs`, `train.py`, `export.py`, `lang.mjs` | writes the same `nlu.bin` as in the app |
| Places | in `place`: `scowl.mjs`, `massive.py`, `ur.py`, `build.mjs`, `targets.mjs`, `final.mjs`, `contest.mjs ../../server/geo.js test`, `ur_eval.mjs ../../server/geo.js test` | |

The aftershock study takes about 2 minutes on a laptop, the others less.

`loss_export.py`, `af_export.py` and `lang.mjs` write into the app. Keep a copy if you experiment.

## 3. The Solve tools (version 3.0)

The scripts are in `research/solve`, the assistant in `research/nlu`. Extra data, about 2 GB:

```bash
cd research && mkdir -p data/g2 data/g2/links
cd data/g2
git clone --depth 1 https://github.com/NOAA-PMEL/FerretDatasets
git clone --depth 1 https://github.com/Tristan-Hotham/tsunamis
git clone --depth 1 https://github.com/Tristan-Hotham/hurricane-tracks
git clone --depth 1 https://github.com/GlobalFishingWatch/training-data     # needs git-lfs
git clone --depth 1 https://github.com/reportsmishing/Smishing-Dataset-IMC25 imc25
git clone --depth 1 https://github.com/InsharahKhan941/scamshield insharah
git clone --depth 1 https://github.com/Daniyalch226/sms-smishing-detector mendeley
git clone --depth 1 https://github.com/openphish/public_feed
git clone --depth 1 https://github.com/citizenlab/test-lists testlists
git clone --depth 1 https://github.com/openaddresses/population oapop
git clone --depth 1 https://github.com/datasets/population wbpop
git clone --depth 1 https://github.com/CDAC-lab/UNISOLAR
git clone --depth 1 https://github.com/TakeLab/ashnee
git clone --depth 1 https://github.com/rfordatascience/tidytuesday tidy
```

* Phishing lists: the files `phishing-domains-ACTIVE1.txt`, `phishing-domains-ACTIVE2.txt` and `phishing-links-ACTIVE1.txt` of https://github.com/mitchellkrogza/Phishing.Database, and a list of popular sites, into `data/g2/links/`. These lists change every day, so your numbers will differ a little.
* Reference programs: `pip install pvlib rasterio pyproj`, `npm install adhan @neaps/tide-database @neaps/tide-predictor astronomy-engine`, and https://github.com/mdljts/wbgt.

| Study | Order | What you should see |
|---|---|---|
| Scam messages | `scam.py`, `scam_model.py`, `scam_flag_model.py`, `scam_final.py` | 320 tricky messages: AUC about 0.89 |
| Scam links | `link_data.py`, `link_model.py` | new domains: AUC about 0.96 |
| Scam files for the app | `guard_export.py`, then `check_guard_parity.mjs` | largest difference 0.0002 |
| Ship behaviour | `fish_data.py`, `fish_model.py`, `fish_neg.py`, `fish_export.py`, `check_fp.mjs` | 85% found, 3.1% of cargo ships flagged |
| Tsunami time | `ts_data.py`, `ts_grid.py`, `ts_time.mjs`, `ts_cmp.py` | 14.9 min for 1 to 3 hours, straight line 31.8 |
| Tsunami chance | `ts_prob.py`, `ts_acc.py`, `ts_export.py` | half a metre or more: 20.6 expected, 26 happened |
| Strong shaking | `hz.py`, `hz2.py`, `hz3.py`, `hz4.py`, `hz_export.py`, `check_hz.mjs` | 0.273 against 0.449 |
| People | `pop.py`, `pop_check.py` | Türkiye 2023: 9.8 million |
| Cyclones | `tc_build.mjs`, `tc_test.mjs` | 0.2372 against 0.3058 |
| Solar | `solar_test.mjs` | nine of eleven roofs within 3% |
| Heat, sun, statistics | `check_wb.mjs`, `check_sun_ref.py`, `check_sun_par.mjs`, `check_stat_ref.py`, `check_stat.mjs` | |
| Tides, prayer | `tides_build.mjs`, `tide_check.mjs`, `pray_check.mjs` | |
| News types | `news_types.py` | rules 81% right |
| Assistant | in `nlu`: `node build.mjs`, `cv.py`, `node cvtune.mjs`, `FINAL=1 node build.mjs`, `export.py`, `node system.mjs` | 72% on left-out sentences |
| Reference file of the unit tests | `mkref.mjs` | writes `solve-reference.json` |

Files whose names start with `check_` compare the app with an outside program. The reference numbers are read from `solve/out`.
