# How far can the forecasts be trusted?

**Short answer:** on 758 large earthquakes it had never seen (2017 to 2023), the aftershock forecast meant what it said, and its error was 19% smaller than that of version 2.0. All other tests are in `ALGORITHMS.md`.

## Aftershocks: at least one M5+ in the next 7 days

| Measure | Value |
|---|---|
| Happened | 41.7% of cases |
| Average forecast | 36.6% |
| Brier score (0 is perfect) | 0.176, against 0.221 for a guess by size and 0.218 for version 2.0 |
| Better than version 2.0 | 19% (95% interval 14% to 24%) |
| Ranking (AUC) | 0.81, against 0.67 |

| Forecast said about | It happened | Cases (six questions together) |
|---|---|---|
| 2% | 3% | 1,452 |
| 7% | 10% | 809 |
| 14% | 15% | 812 |
| 27% | 28% | 569 |
| 42% | 41% | 405 |
| 59% | 62% | 247 |
| 79% | 78% | 156 |
| 97% | 95% | 98 |

The average forecast on the day of the earthquake is a little low (37% against 42%).

## How the test was kept fair

* The method was chosen on 2002 to 2016. The years 2017 to 2023 were used once, at the end.
* The version in the app was then fitted again on 2002 to 2023. So **Lab, Test it yourself** uses only earthquakes since January 2024, which that version has never seen.
* The live record stores each forecast before its outcome is known.

## What this does not show

* Aftershocks below M5 were not tested.
* Many small aftershocks are missing from the catalogue in the first hours after a large earthquake.
* USGS publishes its own forecasts after some earthquakes, with more local data. When it does, use that.

## Check it yourself

* `research/README.md` explains how to rebuild every number.
* `npm test` compares the app with the reference results of the study on 25 real earthquakes.

## The assistant

* **Plain questions:** two sets of new sentences in English, Roman Urdu and Urdu lead to the right action in 95% of 159 and 96% of 135 cases.
* **Roundabout questions:** on 113 sentences used once, 65% were right at once, another 18% were one tap away among the offered buttons, and 11% led to a wrong action.
* **Other people's sentences** (MASSIVE): 88% in English, 93% in Urdu.

The first two were written by the developer side. When it is unsure it asks, and it remembers your answer.

## The Solve tools

| Tool | Kind of proof | Where to be careful |
|---|---|---|
| Scam check | learned, tested once on 320 tricky messages by other people: 84% found, 20% false alarms | "No warning sign" is not proof. New tricks pass |
| Ships | learned, tested on unseen ships: 85% of fishing found, 3% of cargo ships flagged | leads only; the open ocean is not covered |
| Tsunami chance and time | tested on later quakes and on the other half of the arrivals | first hour: 11 minutes typical error, no better than a straight line |
| Safe place: earthquake | tested once on 2013 to 2023, then adjusted | quiet faults look safe and are not |
| Safe place: cyclone | tested on four later periods | small islands have few records |
| Safe place: flood, heat, air | public models (GloFAS, ERA5, CAMS), shown as they are | they do not know your street, drains or walls |
| Solar | formula equal to pvlib; 9 of 11 real roofs within 3% | shade, dust and faults are unknown |
| Heat and work | equal to the authors' program within 0.2 °C | hot machines, asphalt and tin roofs come on top |
| Irrigation, drought, disease weather | world standard methods, arithmetic checked | not checked against probes in your soil |
| Field from space | equal to the standard library | clouds; fields under half a hectare have few pixels |
| Tides, prayer, new moon | equal to the reference programs | storm surge is not in a tide table; follow your moon-sighting committee |
| Local forecast | graded on the last 30 days at your place, in the tool itself | measured against the ERA5 record, not a thermometer on your roof |
| Travel advice, airport weather, internet cuts, first aid | the public source, with its name and time | sources can be late |

**When a source does not answer,** no tool calls a place safe or clear. It says which source is missing, and that the check is incomplete. This was tested by switching the sources off, one group at a time and all together.

`npm test` runs 72 checks. They compare the app with outside programs (scikit-learn, pvlib, SciPy, the Liljegren program, adhan, pyproj) and with worked examples.
