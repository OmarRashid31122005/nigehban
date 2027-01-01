# The algorithms, and how each one was chosen

NIGEHBAN is built as a set of contests. For every job, several methods were tried on real data. The simplest method that won was adapted to this app; the others were left out. This page says what was tried, what won, by how much, and where the result can fail.

**Rules of the contest**

1. Methods were chosen and tuned on older data. The final test used newer data and was run once.
2. A more complicated method had to be clearly better, not equal. Equal means the simple one stays.
3. Every claim below can be rebuilt with the scripts in `research/`.

Part A covers watching the world (version 2.1). **Part B covers the Solve tools (version 3.0).**

# Part A: watching the world

## Results at a glance

| Job | Test data | Version 2.0 | Version 2.1 |
|---|---|---|---|
| Aftershock forecast (M5+ in 7 days), error | 758 earthquakes of M6+, 2017 to 2023 | 0.218 | **0.176** |
| The same for earthquakes inside an older sequence | 875 earthquakes | 0.401 | **0.171** |
| Chance that an earthquake kills 10 or more | 14,630 earthquakes, 2012 to 2020 | not available | **50 expected, 56 happened** |
| Shaking estimate, typical error | 213 observed maxima | 1.32 intensity units | **1.27** |
| Silent ships, false alarms | 33 days of real Danish tracks, simulated receivers | 28.7 a day | **1.1 a day** |
| Silent ships found | the same, 428 switch-offs | 85% | **89%** |
| GPS jamming, quiet hours with a false alarm | real Swiss traffic, 8% faulty aircraft | 28% | **0 of 1,500** |
| GPS jamming, error in the place | the same, simulated jammers | about 45 km | **9 to 21 km** |
| Aircraft position, 15 s after an update | 235 real flights | 1,955 m | **159 m** |
| Assistant picks the right action | 135 new sentences, run once | 56% | **92%** |
| Assistant, Urdu questions by other people | 345 requests from MASSIVE | 49% | **89%** |
| Roman Urdu recognised as Roman Urdu | 3,549 real comments | 35% | **99.5%** |
| Ordinary words mistaken for a town | 3,730 real Roman Urdu comments | 11.4% | **2.4%** |
| Places found in Urdu requests | 216 requests from MASSIVE | 62% | **78%** |
| Misspelled big cities found | random one-letter slips | 0% | **98%** |

For errors, lower is better. The first two rows use the Brier score: 0 is perfect.

## 1. Aftershocks

**Tried:** the 2.0 formula, a base rate by size, logistic regression, random forest, gradient boosting, an epidemic (ETAS-type) model, and a gamma-Poisson model in several versions.

**Won:** the gamma-Poisson model. It starts from the size and depth of the earthquake, multiplies by how active this area has usually been after past earthquakes (learned from 2000 to 2023, within 1,000 km, nearer ones count more), adds what is left of any older and larger sequence nearby, and then corrects itself with the aftershocks seen so far.

**Test:** fitted on 2002 to 2016, tested once on 758 earthquakes of M6 or more from 2017 to 2023.

| Question | Happened | Version 2.0 | Version 2.1 | Better by (95% interval) |
|---|---|---|---|---|
| M5+ in the next 7 days | 41.7% | 0.218 | 0.176 | 19% (14 to 24) |
| M5.5+ | 22.0% | 0.155 | 0.131 | 15% (10 to 20) |
| M6+ | 8.6% | 0.075 | 0.067 | 11% (5 to 16) |
| M5+, asked after one day | 23.2% | 0.162 | 0.130 | 20% (12 to 27) |
| M5+, asked after three days | 16.4% | 0.119 | 0.096 | 20% (11 to 28) |

When it said about 14%, 27%, 42%, 59%, 79% and 97%, it happened in 15%, 28%, 41%, 62%, 78% and 95% of cases.

**What was wrong in 2.0:** for M5+ it was no better than a guess from size alone. For an earthquake inside an older sequence it said 19% on average, and it happened 59% of the time.

**Not better, so left out:** random forest, boosting and logistic regression scored the same within the error, and they cannot show their reasons. The epidemic model gained nothing over counting the aftershocks seen.

**Limits:** below M5 it is not tested. It gives chances, never a time or a place. When USGS publishes its own forecast, use that.

## 2. Will an earthquake be deadly?

**Tried:** size only, the 2.0 score, USGS fatality rates on our own town list, logistic regression, random forest, boosting.

**Won:** a logistic model in which every input can only raise the risk: size, strongest shaking in a town, people exposed at three levels, and how weak buildings are in that country (from the public USGS PAGER rates).

**Test:** trained on 2000 to 2011, tested on 14,630 earthquakes of 2012 to 2020 against the NOAA record of deaths.

| Deaths | Expected | Happened | Ranking (AUC) |
|---|---|---|---|
| 1 or more | 150 | 203 | 0.96 |
| 10 or more | 50 | 56 | 0.99 |
| 100 or more | 17 | 18 | 0.996 |

The chance of at least one death is somewhat too low. The severity number of an earthquake is now this chance on a scale: in the test, about 4% of the earthquakes between 25 and 50 killed ten or more people, 22% of those between 50 and 75, and 60% of those above 75.

When USGS has published its own PAGER result, NIGEHBAN shows that instead of its own estimate.

## 3. Shaking

The formula of Allen, Wald and Worden (2012) stays. For earthquakes 35 to 200 km deep it was about 0.8 units too weak, so a correction was added that fades with distance. On the later half of 213 observed maxima the error fell from 1.33 to 1.26. A version with a simulated fault line matched worse and was dropped.

**Limit:** one intensity unit of error is normal. In the one case compared with PAGER's own numbers, we counted about twice as many people.

## 4. Silent ships

**Tried:** a fixed time limit, the 2.0 rule (time, plus neighbours still heard), and a likelihood ratio.

**Won:** the likelihood ratio. At every poll it asks how often a message from this spot normally arrives, and whether other ships near it are heard right now. It adds up the evidence that this ship is still sending but unheard, against the evidence that it stopped. It alarms at 10.

**Test:** 33 days of real ship tracks around Denmark. The receivers and the 428 switch-offs were simulated, so the truth is known.

| | Found | False alarms a day | Typical delay |
|---|---|---|---|
| Fixed 25 minutes | 95 to 98% | about 180 | 24 min |
| Version 2.0 | 85% | 28.7 | 24 min |
| Version 2.1 | 89% | 1.1 | 39 min |

**Price:** it waits about 15 minutes longer. With only 4 receivers it finds few switch-offs, but false alarms stay rare.

**Limit:** real receivers fail in ways a simulation does not cover. A silent ship is a lead, not proof.

## 5. GPS interference

**Tried:** a fixed percentage per map square (2.0), a circular scan, and a circular scan that knows each aircraft's own record.

**Won:** the scan with the aircraft's own record. An aircraft with a faulty unit reports poor accuracy everywhere, so it says nothing about a place. Circles of six sizes are tried around each report, and the best one must reach an evidence of 9.

**Test:** real aircraft over Switzerland with simulated jammers of 20 to 100 km. No false alarm in 1,500 quiet hours, even with 8% faulty aircraft. Jammers of 35 km and larger are found 93 to 100% of the time. At 20 km it finds 72%.

A second sign is counted as well: three or more aircraft that seem to jump to the same spot, which is typical of false GPS signals. **This rule has not been tested on real spoofing.**

## 6. Moving aircraft and ships

Positions arrive every few seconds to a minute. In between, 2.0 left the symbol standing still. Now each one moves along its speed and heading, and a turn slowly fades out (40 s). Straight line, constant turn, acceleration and three damped turns were compared; the damped turn was best at 60 s. The error after 15 s fell from 1,955 m to 159 m, and after 60 s from 7,765 m to 1,144 m.

## 7. The assistant

It works without any key or internet service.

* **Rules** read numbers, places and clear commands.
* **A small language model** (16,384 features, 84 actions, 530 KB when sent) names the action when the wording is new. It runs in your browser in about a tenth of a millisecond. Besides words, spelling and letter groups it knows **word families** in three languages: peas, piyaz and گندم are all crops.
* **A vote.** A rule adds a bonus to its action: 3 for a narrow rule, 1 for a loose one. The best sum wins. Below a floor the answer is "not sure", with the three best guesses as buttons. When two readings are close, the answer comes with "Or did you mean".
* **A memory of your own wording:** it remembers which guess you picked. This stays on your device.

**How it was measured.** Seven sets of sentences were written before the model or rules saw them.

| Set | Sentences | Right at once |
|---|---|---|
| 1 and 2: the 47 old actions (version 2.1: 96% and 98%) | 159 and 135 | 95% and 96%, now with 84 actions to choose from |
| 5: first blind check of the new tools | 120 | 74% |
| 6: second blind check, after more training sentences | 119 | 54% (these were made harder on purpose) |
| 7: third blind check, after the word families and the vote | 113 | **65%**, and 83% with one tap on the offered buttons; 11% a wrong action |

In between, 921 further sentences were checked by leaving each quarter out of training in turn: 62% right with the old way of combining rules and model, 72% with the vote. The bonus and the floor were chosen there.

All sets were written by the developer side, sets 6 and 7 in roundabout words ("the okra bed is cracking, is it time to turn on the pump"). For the version that ships, the sentences of sets 3 to 7 were added to the training, so on them it is right almost always; that number means nothing. Expect plain questions to work and unusual ones to need a tap.

On requests written by other people (the MASSIVE set), the model understands 93% of the Urdu and 88% of the English questions about weather, news and money, and leaves alone 97% and 95% of the requests that are not for it.

**Which language?** Version 2.0 looked for two marker words and missed 65% of Roman Urdu, so it often answered in English. A logistic model over words and letter groups (8 KB) gets 99.5% of Roman Urdu and 99.9% of English right.

**Place or word?** "Taza" is a city in Morocco, and it means "fresh". Each candidate is scored: size of the place, ordinary word or not, how the sentence points to it ("in X", "X mein"), and spelling distance. Urdu names of 9,300 places were added, with states, seas, islands and mountain ranges. On unseen Urdu requests that mention a place, 78% are now located, before 62%; most of the rest name a shop or a house. Matching by sound found only 58% of misspelled cities, plain edit distance 98%.

## 8. Activity of a region

* **b-value:** changed to the "b-positive" method (van der Elst 2021). In simulated catalogues the older method was about 0.2 too low after an M7; the new one stays close to the truth. The price is a somewhat larger uncertainty in quiet periods.
* **Is this month unusual?** The 2.0 test was compared with two others. It was already right (1.6% false alarms at the 1% level), so it stays.

## 9. Speed

* Everything on the server answers in about 1 to 2 ms, including the search for people within reach of an earthquake.
* Moving things have their own drawing layer, so a gliding aircraft never redraws the rest. With 6,000 aircraft on screen, dragging the map ran at 47 frames a second instead of 41, on a computer without a graphics card.
* 7,000 satellites are placed in about 25 ms, every 3 seconds. In 2.0, choosing only Starlink showed nothing on the 2D map; this is fixed.
* The language model adds about 300 KB to the first visit. After that it is stored on the device.

# Part B: the Solve tools

Three kinds of tools, and the app says which one you are looking at:

* **Learned from data and tested on unseen data:** scam check, ship behaviour, tsunami chance, long-term shaking, cyclone chance, the local forecast.
* **Known formula, checked against its reference program:** sun and solar output, heat stress, irrigation, drought index, tides, prayer times and new moon, satellite field pictures, tsunami travel time.
* **Public record or rule, shown as it is:** weather of a past day, travel advice, airport weather, internet cuts, first aid.

## 10. Scam check

**Messages.** Trained on about 78,600 messages: real scam texts reported by victims (IMC25), ordinary SMS, everyday requests, Roman Urdu comments, and Pakistani examples in English, Roman Urdu and Urdu. Numbers, links and phone numbers are first turned into the same shape. The model is a logistic one over words, word pairs and letter groups, plus eleven warning signs that are also shown to the user (hurry or threat, prize, asks for a PIN, job with a fee, relative with a new number, and so on).

| Test | Found | False alarms |
|---|---|---|
| Scam texts reported by victims, held out (21,800) | 95% | chats 0.5%, requests 0.3%, Roman Urdu comments 0.3% |
| **320 tricky messages by other authors, used once** | **84%** | **20%** |
| The same at the level "very likely" | 47% | 3.4% |

The last two rows are the honest ones for clever scams and for real bank messages. This is why the tool has three levels and lists its reasons instead of saying "safe".

**Links.** 524,600 links. The model looks only at how the address is built (brand name in the wrong place, cheap ending, digits, length). On 118,000 links whose domains it had never seen: ranking (AUC) 0.96; at 1% false alarms it finds 77% of phishing domains, and 73% of the phishing links published that day by OpenPhish. The app adds a list of official Pakistani and world domains, a list of popular sites, the daily Phishing.Database list, and the age of the domain.

**Limits:** a new scam in new words can pass. A shop page or form on a well-known site can be a scam although the site is real; the tool says so.

## 11. Ship behaviour

**Question:** is this ship fishing, drifting, waiting or travelling? **Data:** 274 ships whose tracks were labelled by experts for Global Fishing Watch, and 2,875 Danish cargo ships and tankers as counter-examples. **Tried:** slow speed alone, logistic regression, random forest, boosting (balanced accuracy 0.85, 0.88, 0.91, 0.91 on unseen ships).

**Won:** boosting with 60 small trees over 15 numbers from the last three hours: speed, its changes, and how much the ship turns. On ships it had never seen it finds 85% of the fishing, and it calls 3.1% of cargo ships fishing. Two ships closer than 500 m for two hours at less than 2 knots, away from port, count as a meeting (the rule of Global Fishing Watch).

**Limits:** free receivers see coasts, not the open ocean. A meeting or fishing sign is a lead, not proof of anything illegal.

## 12. Tsunami

**Arrival time.** The wave travels at a speed set by the depth of the sea. The app solves this on a grid of the sea floor (about 18 km) in about a second. The records are 3,411 arrivals of 267 tsunamis since 1952. Two numbers (the size of the source and a 1.5% slower wave) were set on half of the tsunamis; the table shows the other half:

| Wave travelling for | Straight line at one speed | NIGEHBAN | Records |
|---|---|---|---|
| Deep-ocean gauges | 22.5 min | **6.5 min** | 82 |
| up to 1 hour | 10.4 min | 10.8 min | 369 |
| 1 to 3 hours | 31.8 min | **14.9 min** | 392 |
| 3 to 8 hours | 44.3 min | **18.5 min** | 463 |
| 8 to 40 hours | 59.1 min | **33.8 min** | 623 |

Typical error (median). In the first hour it is no better than a straight line, and half of the arrivals are off by more than 11 minutes, because harbours and bays are smaller than the grid.

**Chance.** A formula with size, depth, sea around the quake and distance to deep water, fitted on 2000 to 2014. On 1,237 quakes of 2015 to January 2024: waves of half a metre or more, 20.6 expected, 26 happened (AUC 0.96). Random forest and boosting were no better.

**Limits:** for the first wave at a near coast no computer is fast enough. A strong or long shake at the coast is the warning. Landslides and volcanoes make waves this tool cannot foresee.

## 13. Strong shaking in the coming years

**Method:** every main shock since 1900 raises the chance around it; the shaking formula of Part A turns this into the chance of intensity VI (felt strongly, light damage) and VII (damage) at the place. **Test:** chosen on 2007 to 2012, tested once on 2013 to 2023 for 4,442 cities: error (log score) 0.273, against 0.449 for the same chance everywhere and 0.383 for the method that only asks "did it happen before?". In that test it expected 859 cities with VI and 736 had it; for VII, 298 against 222. So it was somewhat too high. The final version was adjusted on five periods between 2007 and 2023; there it expects 0.94 to 1.20 times the number that happened. Because those periods were used for the adjustment, only the years after 2023 will be a new test.

**Limits:** a fault that has been quiet for centuries looks safe here and is not. For construction, the national building code map decides.

## 14. Cyclones

4,098 storms of 1980 to 2025 (IBTrACS). Counting the storms that passed within 100 km is a poor forecast because it is mostly luck. Counting within 200 km (250 km for the strongest) and scaling down was better on all four test periods for 3,771 cities: log score 0.237 against 0.306, expected against happened 1.04 to 1.06.

## 15. People living in an area

The world grid GPWv4 (2015), brought to 2025 with World Bank figures, in cells of about 11 km. For the Türkiye earthquake of 2023 it gives 9.8 million people under very strong shaking; the official estimate is 9.0 million; the city list used before gave 4.9 million. For circles under 15 km the tool says that the number is rough.

## 16. Solar output

Sun position (within 0.02 degrees of pvlib), direct and scattered light, light on the tilted panel (within 1.4% of pvlib), panel heat, inverter limit. The only fitted number is the total loss, 22%, set on eleven real roofs in Melbourne. On eleven other roofs, given measured sunlight, nine gave within 3% of the computed yearly output. Two gave 16% and 28% less, as happens with shade, dirt or faults. Three of the 25 roofs had clearly wrong records and were left out. The weather for your place comes from the ERA5 record, which adds a few percent of its own error. Shade and dust are not known to the tool.

## 17. Heat and work

The heat-stress index WBGT is computed with the method of Liljegren and others (2008), the one weather services use. Against the authors' own program: typical difference 0.01 °C, largest 0.21 °C. Work and rest follow the formula of the US safety institute NIOSH (2016).

## 18. Farm

* **Irrigation:** the FAO-56 water balance for 35 crops and six soils. It keeps a daily account of water in the root zone, and warns when the plant is about to suffer. Checked: what goes in equals what goes out. Not checked against soil probes: dig a hand deep before a large irrigation.
* **Field from space:** Sentinel-2 pictures (10 m) are read directly by the app. Cloudy pixels are removed. The numbers equal those of the standard library (rasterio).
* **Drought:** the standard index SPI from 35 years of rain, equal to SciPy to eight digits.
* **Disease weather** (rust, late blight and others) and animal heat stress (THI) are published rules. They say that the weather suits a disease, not that it is there.

## 19. Sea, sky and prayer

Tides come from 3,602 stations with the Neaps predictor; our compact station file gives heights within 1.4 cm (median) of the full one. Prayer times agree with the adhan library within half a minute (Asr within about one minute) for 840 cases. The new-moon tool uses Yallop's criterion; it fitted 13 of 15 Pakistani month starts of 2019 to 2026. The two that did not fit were the disputed Eids of 2020 and 2021. Follow your moon-sighting committee.

## 20. The local forecast

Six weather models are compared with what was measured at your place over the last three months. Each model's habit of being too warm or too cold is removed, and better models count more. It is graded on the last 30 days, each day predicted only from earlier days, and the tool shows that error next to the best single model. The corrected mix must first beat the plain average of all models on earlier days; otherwise the average is used. In the first check on real data (Karachi, December 2026) the average had an error of 0.41 °C, the mix 0.45 and the best single model 0.51, which is why this rule was added.

## 21. Early news

Headlines about one event are grouped by shared rare words, and an event rises when several independent outlets report it within three hours. The kind of event is found with word rules: 81% right on labelled news (average F1 0.74). A trained model reached 0.76, not enough to replace rules that can be read.

# Both parts

## What is simulated, and what is not

| Real data | Simulated |
|---|---|
| Earthquakes, deaths, observed shaking, ship tracks, aircraft tracks, tsunami arrivals, storm tracks, scam messages and links, solar output, sentences from MASSIVE, CLINC150 and Roman Urdu comments | Receivers and switch-offs of ships, jammers, slips in city names, catalogues for the b-value check |

Live feeds can change their format or stop answering. The app then says which source did not answer.

## Data used for the contests

Part A: USGS catalogue (public domain), NOAA significant earthquakes (public domain), USGS PAGER fatality rates (CC0), Danish Maritime Authority AIS (through the TrAISformer project), OpenSky samples of the `traffic` project, Amazon MASSIVE 1.1 (CC BY 4.0), CLINC150 (CC BY 3.0), Roman Urdu Data Set, UCI, Zareen Sharf (CC BY 4.0), Natural Earth (public domain), GeoNames (CC BY 4.0), SCOWL word lists (Kevin Atkinson, notice in `docs/NOTICES.md`).

Part B: all sources with their licences are listed in `docs/NOTICES.md`.
