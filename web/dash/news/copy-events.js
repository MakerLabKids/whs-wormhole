/* Newsroom copy: EVENTS, what changed today (news/engine.js eventsFor), and the building's weather
   desk (building). Written from the bins' real week of 2026-12-03 to 12-09: Bin 70's bedding rose
   3 cm between 5 and 9 one morning, three lasers saw the ceiling (lids up), probes read 28-29 °C for
   a moment on install day (warm hands), the Soil Squad's soil ran warmer than its own air, moisture
   climbed in most bins day after day, and the whole building cooled a degree in two days.
   A clause in [square brackets] drops out when its token has nothing (a time not known).
   Tokens, per event:
     feast     {team} {rise} {cm} {when}      the surface came up: food or bedding went in
     peek      {team} {far} {usual} {when}    the laser saw far past the bedding: the lid was up
     sink      {team} {drop}                  the bedding settled or got eaten down
     warmhand  {team} {peak} {usual} {when}   a soil probe briefly far warmer than its day
     soak      {team} {was} {now} {up}        wetter than the last day with readings
     dryout    {team} {was} {now} {down}      drier than the last day with readings
     compost   {team} {soil} {air} {by}       the soil warmer than the air above it
     pressure  {team} {dir} {by} {p} {kind}   the barometer moved 3 hPa or more (kind: fair / stormy)
   Desk: cooler / warmer / wetter / drier {by} {bins} {of}; pressureUp / pressureDown {by}; coldest {when} {bins}. */
(function (N) {
  N.copy.events = {
    feast: {
      head: ["Room Service at {team}!", "{team}'s Bedding Rises {cm}", "Breakfast Is Served at {team}", "Delivery Day at {team}",
        "{team}: The Floor Just Got Higher", "Food Drop Spotted at {team}"],
      story: ["The laser on {team}'s lid noticed the surface jump up {rise}[ by {when}]. Something new landed on top, and the worms have opinions about it already.",
        "{team}'s bin got {cm} fuller[ around {when}]. Our reporters suspect a delivery of scraps. The worms suspect a party.",
        "Overnight it was quiet; then the surface rose {rise}[ by {when}]. Somebody fed {team}. The worms will be talking about this for days (slowly).",
        "A fresh layer arrived at {team}: {cm} of it. The surface is closer to the lid than it has been all week.",
        "{team}'s distance sensor reports the bedding is {rise} higher than yesterday. Either somebody fed the worms, or the worms are building a tower.",
        "Good news from {team}: dinner. The bin rose {cm}[, all at once, around {when}]. Worms eat about half their weight a day, so this will not last."],
      brief: ["The surface rose {rise}[ around {when}]: somebody brought food.", "Also: {cm} of fresh bedding or food arrived.", "A delivery came in, too: up {rise}.", "And the bin got {cm} fuller today."]
    },
    peek: {
      head: ["Who Opened {team}'s Lid?", "Peekaboo at {team}", "{team}'s Laser Sees the Ceiling", "Lid Lifted at {team}[ at {when}]",
        "Daylight Visits {team}", "Somebody Peeked at {team}"],
      story: ["[At {when}]{team}'s lid laser usually sees bedding {usual} away. Today it saw {far}, which is roughly the ceiling. Somebody lifted the lid to say hello.",
        "For a moment, {team}'s distance sensor read {far} instead of the usual {usual}. Translation: the lid was open. The worms all pretended to be asleep.",
        "Surprise inspection at {team}[ at {when}]! The laser measured {far} (normally {usual}), the sign of a lid swung open. The worms report that it was very bright.",
        "{team}'s laser briefly lost the bedding and measured {far} of open air. A visitor! Worms hate light, so keep peeks short and sweet.",
        "Someone checked on {team} today: the laser jumped from {usual} to {far}. Checking is caring. Closing the lid afterward is also caring.",
        "Lid-watch: {team}'s sensor caught a peek[ at {when}], reading {far} of sky. Did they bring snacks? Sources say: unclear."],
      brief: ["The lid came off for a look[ at {when}]: the laser saw {far}.", "Somebody peeked in, too (the laser read {far}).", "Also: one lid-lift[ at {when}]. Hello up there!", "A quick peek happened: {far} of open air for a moment."]
    },
    sink: {
      head: ["{team}'s Bedding Sinks {drop}", "The Great Settling at {team}", "{team}: Going Down", "Something's Eating {team}'s Floor"],
      story: ["{team}'s surface is {drop} lower than yesterday. The bedding is settling, or the worms are eating their way down. Either way: busy worms.",
        "The laser at {team} measures {drop} more space under the lid than yesterday. Worms turn food and bedding into castings, and castings take up less room.",
        "Down, down, down: {team}'s bin dropped {drop} since yesterday. Time to think about the next meal?",
        "{team} has {drop} of headroom it did not have yesterday. The worms have been eating, or everything got cozier and squished down."],
      brief: ["The bedding sank {drop} since yesterday.", "Also, the surface went down {drop}: eating, or settling.", "And {drop} more room under the lid than yesterday."]
    },
    warmhand: {
      head: ["Hot Hands at {team}!", "{team}'s Thermometer Gets a Hug", "A {peak} Mystery at {team}", "Who Warmed Up {team}'s Probe?"],
      story: ["{team}'s soil probe usually reads about {usual}. [At {when} ]it shot up to {peak}, about the temperature of a warm hand. Our reporters suspect a hand.",
        "For a moment {team}'s soil was {peak}. Not a heat wave: soil does not warm that fast. Somebody was holding the probe. Science is very hands-on.",
        "Temperature spike at {team}: {peak}[ at {when}], against a usual {usual}. The worms did not do this. Somebody with warm fingers did.",
        "{team}'s probe got a quick warm-up to {peak}. Probes read best when they are deep in the bedding and left alone, like worms."],
      brief: ["The soil probe hit {peak} for a moment[ at {when}]: a warm hand, probably.", "Someone held the probe, too (it read {peak}).", "Also: a short spike to {peak}. Hands off the thermometer!"]
    },
    soak: {
      head: ["{team} Soaks It Up", "{team}: Damper Than Yesterday", "Moisture Rising at {team}", "{team} Gets a Drink"],
      story: ["{team}'s moisture went from {was} to {now}, up {up}. Water works its way down slowly; the worms will follow the damp.",
        "Wetter news from {team}: {now} today, {was} last time. Somebody watered, or the probe is settling deeper into the bedding.",
        "{team} is {up} damper than before ({was} then, {now} now). Worms breathe through their skin, so damp is good. Soggy is not. Watch this one.",
        "Moisture at {team} climbed to {now}. Like a sponge, the bedding takes a while to drink it all in."],
      brief: ["Moisture went up {up}, to {now}.", "And it is damper: {was} before, {now} now.", "Also wetter than last time ({now})."]
    },
    dryout: {
      head: ["{team} Is Drying Out", "Thirsty Trend at {team}", "{team}: Less Damp Than Yesterday", "{team} Needs a Spritz?"],
      story: ["{team}'s moisture slipped from {was} to {now}, down {down}. Bedding should feel like a wrung-out sponge. Time for a spray?",
        "Drier at {team}: {now} today against {was} before. Worms need damp skin to breathe. A light mist would help.",
        "{team} lost {down} of moisture since last time. Check the bedding with a finger: if it crumbles, give it a drink.",
        "The moisture probe at {team} says {now}, down from {was}. Not a crisis yet, just a hint."],
      brief: ["Moisture fell {down}, to {now}.", "Also a bit drier ({was} to {now}).", "And the bedding lost {down} of damp."]
    },
    compost: {
      head: ["{team}'s Compost Is Cooking", "{team}: Warmer Below Than Above", "Tiny Heater Found in {team}", "{team}'s Bin Makes Its Own Heat"],
      story: ["{team}'s soil is {soil}, the air above it {air}: the bedding runs {by} warmer than its own air. Microbes breaking down food give off heat. The bin is a very small, very slow oven.",
        "Down in {team}'s bedding it is {soil}; up top, {air}. That {by} of extra warmth comes from billions of microbes busy composting.",
        "Science fact, live from {team}: rotting food makes heat. Their soil is {by} warmer than their air today.",
        "{team}'s worms have underfloor heating: {soil} in the bedding, {air} in the air. Thank the bacteria."],
      brief: ["The bedding is {by} warmer than the air above it: compost at work.", "Also: soil {soil}, air {air}. The microbes are cooking.", "And it is {by} warmer underground than above."]
    },
    pressure: {
      head: ["{team}'s Barometer Goes {dir}", "Weather Change Spotted by {team}", "{team} Feels the Pressure", "{team} Forecasts {kind} Skies"],
      story: ["{team}'s air sensor caught the pressure moving {dir} {by}, to {p}. Rising pressure usually brings fair weather; falling brings storms. Check outside!",
        "Barometer news from {team}: {dir} {by} since yesterday. The worms felt it first; worms often come to the surface before rain.",
        "The air in {team}'s bin is under {p} of pressure, {by} {dir} on yesterday. A {kind} spell is on its way, says our worm forecaster.",
        "{team} is the school's weather station today: pressure {dir} {by}. Look out the window and see if the worms were right."],
      brief: ["The barometer moved {dir} {by}: {kind} weather ahead?", "Also: pressure {dir} {by}, to {p}.", "And the air pressure went {dir} {by}."]
    }
  };
  N.copy.desk = {
    cooler: ["The whole building cooled {by} since yesterday ({bins} of {of} bins felt it). Sweater weather, worm-style.",
      "Chilly trend: {bins} of {of} bins are {by} cooler than yesterday. The worms are huddling.",
      "School-wide cooldown: the bins lost {by} on average. Winter is knocking on the lid.",
      "{bins} bins got cooler today, by {by} on average. Slow worms ahead."],
    warmer: ["The building warmed {by} since yesterday ({bins} of {of} bins). The worms approve.",
      "Warm-up! {bins} of {of} bins are {by} warmer than yesterday.",
      "School-wide warming: up {by} on average. Somebody turned the heat on, or the sun came out.",
      "{bins} bins got cozier today: {by} warmer on average."],
    wetter: ["Damp news: {bins} of {of} bins are wetter than yesterday, {by} on average. Somebody has been busy with a spray bottle.",
      "Moisture is up across the school ({bins} of {of} bins, {by} on average). The worms are breathing easy."],
    drier: ["{bins} of {of} bins are drier than yesterday, {by} on average. Spray bottles at the ready!",
      "Drying trend: moisture down {by} across {bins} bins. Check your bedding with a finger."],
    pressureUp: ["The barometers rose {by} since yesterday: high pressure, fair weather.", "Pressure up {by} across the bins. Clear skies, says the worm forecast."],
    pressureDown: ["The barometers fell {by} since yesterday: watch for rain.", "Pressure down {by}. Worms like a rainy day; do you?"],
    coldest: ["The building's coldest moment so far today came around {when} (the middle of {bins} bins).", "Coldest hour so far today: about {when}. The heating clocks in after that.",
      "Brrr o'clock today was {when}, by the bins' own thermometers."]
  };
})((typeof window !== "undefined" ? window : globalThis).News);
