# Islamic Life

The module calculates a timetable from a user-selected city or manually entered coordinates and an IANA time zone. Cairo is the initial preset. Neither client requests device location or uses location sensors. The timetable and Qibla calculate on the device using the session's most recently loaded settings. The initial offline fallback is the built-in presets and coordinate preview. The application shell requires a session, and saving settings or worship records requires a connection.

## Calculation

- Prayer times use NOAA's solar declination and equation-of-time approximations. Egyptian General Authority of Survey, Muslim World League, Islamic Society of North America, University of Islamic Sciences Karachi, and Umm al-Qura use the conventions documented by PrayTimes. Per-prayer adjustments are applied after calculating and rounding each event. The standard and Hanafi Asr methods use one and two shadow lengths beyond the solar-noon shadow.
- Dawn and night twilight use the angle-based portion of the adjacent night when twilight extends beyond that limit. At polar locations without the required solar events, affected times are unavailable, and the reminder planner skips them. Local published timetables can differ by observation, calculation convention or local adjustment.
- Hijri dates use the arithmetic Islamic civil calendar with the Friday epoch and the 30-year leap cycle. The screen pairs one Hijri date with each Gregorian civil date. The configured adjustment is available for local moon sightings. Ramadan mode either follows the adjusted calendar or uses a user-supplied inclusive local date range.
- Qibla is the shortest-path initial bearing to the Kaaba at 21.4225° N, 39.8262° E. The bearing is measured clockwise from true north. A magnetic compass may show a different direction.
- The .NET and TypeScript calculators keep equivalent inputs and rules. The Cairo test compares sunrise, solar transit and sunset with published U.S. Naval Observatory data near the same location. Calculation tests also cover school selection, offsets, or a date-line crossing, and dates without a sunset.

[NOAA solar equations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF) · [PrayTimes calculation conventions](https://praytimes.org/docs/calculation) · [Islamic civil calendar](https://www.fourmilab.ch/documents/calendar/) · [Qibla geometry](https://webspace.science.uu.nl/~gent0113/publications/finding_the_qibla.pdf) · [USNO Cairo International reference](https://aa.usno.navy.mil/calculated/rstt/oneday?date=2026-03-21&dst=false&label=Cairo+International&lat=30.1333&lon=31.4&submit=Get+Data&tz=2.00&tz_label=false&tz_sign=1)

## Records and reminders

The authenticated owner is resolved from the session. Prayer checkoffs use the owner, local Gregorian date and prayer as a key. Quran logs use the owner, goal and local Gregorian date as a key. This supports idempotent correction and a composite foreign key prevents linking a log to another account. Quran passages are entered by the user as optional references.

Islamic Life supplies prayer times for the optional calendar overlay. Individual prayer reminders and the Ramadan Suhoor and Iftar reminders are opt-in. The planner uses one stable source per reminder and updates a rolling window that includes the current day and the following 14 days. The hourly planning job extends the window. Actual delivery follows the account's Islamic reminder, notification and quiet-hour preferences.

## Adhkar text

The included Arabic invocations are short transcriptions of the centuries-old public-domain texts of Sahih Muslim and Sunan Abi Dawud. The text, count and collection references were cross-checked against the cited entries. For Abu Dawud, the grading is attributed to Al-Albani. The English meanings were written for LifeFlow. The entries remain available in the application without a network request.

[Sahih Muslim 2692](https://sunnah.com/muslim:2692) · [Sunan Abi Dawud 5088](https://sunnah.com/abudawud:5088)
