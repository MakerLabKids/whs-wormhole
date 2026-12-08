/* Newsroom copy: SOIL TEMPERATURE (the DS18B20 probe in the bedding).
   Tokens: {team} {bin} {v} {min} {max} {avg} {tmin} {tmax} {swing} {yv} {diff}. A clause in [square
   brackets] is left out when a token in it has nothing to say. Seven of each: one per weekday.
   The science: red wigglers (Eisenia fetida) are cold-blooded; they are happiest in bedding at
   15-25 C, slow right down below 10 and start to die above about 30. Their metabolism roughly
   doubles for every 10 C warmer (a "Q10" of about 2). Compost makes its own heat: microbes
   breaking food down can push a pile past 40 C. A DS18B20 says 85 C when it powers up wrong and
   -127 C when it has lost its wire. */
(function (N) {
  N.copy.sensors.soil_t = {
    head: {
      xlo: ["Big Freeze Grips {team}", "Brrr-ing Out the Blankets: {team} at {v}", "{team} Worms Enter Power-Saving Mode", "Ice Age Declared in {team}", "Polar Worm Spotted Near {team}", "{team} Bedding Colder Than a Penguin's Lunchbox", "Slow-Motion Day at {team} as Soil Hits {v}"],
      lo: ["Sweater Weather Down at {team}", "{team} Keeps It Cool", "Chilly Bedding, Steady Nerves at {team}", "A Brisk {v} Below Ground at {team}", "{team}: The Cool Kids' Table", "Light Jacket Recommended for {team}", "{team} Worms Take Things Slow"],
      ok: ["Goldilocks Would Approve of {team}", "Just Right: {team} Holds at {v}", "{team} Bedding Hits the Sweet Spot", "Nothing to Report, Which Is the Report, at {team}", "Perfect Worm Weather Forecast for {team}", "{team}: Comfy, Cosy, {v}", "Temperature Behaving Itself at {team}"],
      hi: ["Things Heating Up at {team}", "{team} Turns Up the Heat to {v}", "Warm Front Moves Through {team}", "{team} Bedding: Toasty", "Is It Just Us, or Is {team} Warm?", "{team} Leads the Class in Coziness", "Compost Kitchen Running Hot at {team}"],
      xhi: ["HEATWAVE: {team} Soil Reaches {v}", "{team} Worms Report Sauna Conditions", "Red Alert, Red Wigglers: {team} Is Cooking", "{team} Too Hot to Handle", "Worms Flee to the Bottom of {team}", "Scorcher at {team}: {v} and Rising", "{team} Declares Heat Emergency"],
      stopped: ["Soil Thermometer Vanishes at {team}", "{team} Probe Stops Talking", "The Case of the Silent Thermometer: {team}", "{team} Loses Touch With Its Own Temperature", "Missing: One Soil Probe, Last Seen in {team}", "{team} Temperature Unknown; Worms Unbothered", "Probe Gone Quiet at {team}"],
      glitch: ["{team} Thermometer Reports Impossible {v}", "Worms in {team} Deny Being on Fire", "{team} Probe Has a Wild Imagination", "Fact Check: {team} Is Not {v}", "Thermometer at {team} Takes a Creative Turn", "Scientists Baffled by {team} Reading", "{team} Probe Reads the Sun's Weather by Mistake"]
    },
    story: {
      xlo: [
        "The bedding at {team} is down to {v}. Red wigglers are cold-blooded, so when the soil is this cold they slow almost to a stop: less eating, less wriggling, fewer cocoons. Scientists call it torpor; the worms call it a very long nap. Is the bin by a window or a draughty door?",
        "{team} recorded {v} below ground[, the coldest it got all day at {tmin}]. Below about 10 °C a worm's body chemistry runs in slow motion. A warmer spot in the room could wake the whole crew up.",
        "Cold snap at {team}: {v}. Fun fact while you shiver: a worm's metabolism roughly halves for every 10 degrees colder. Today's worms are doing the work of half a worm each.",
        "Reporters on the scene at {team} found the worms huddled together at {v}. Worms can't put on a jumper, so they cluster and dig deeper. Check the bin isn't sitting on a cold floor.",
        "At {v}, the bedding in {team} is colder than the worms like (15–25 °C is their happy range). The food will sit there uneaten until things warm up. Somebody check the heater and the window.",
        "{team} is in a deep freeze at {v}[, {diff}]. Worm cocoons hatch slowly in the cold, so the next generation is waiting for spring. Or for someone to move the bin.",
        "Local worm Gary told the Gazette he 'can't feel his segments'. {team} is reading {v}. A worm has around 150 segments, which is a lot of segments to be cold in."
      ],
      lo: [
        "{team} is running cool at {v}: comfortable, but on the chilly side of the class. Cool worms eat a bit slower, so go easy on the food.",
        "A crisp {v} in {team} today. The worms are fine, just unhurried. Cold-blooded animals match the temperature around them, so a cool bin means calm worms.",
        "{team} sits at the cool end of the class at {v}[, {diff}]. No danger, just good sweater weather for invertebrates.",
        "Down at {v}, {team} is one of the cooler bins today. Worms breathe through their skin, and cool, damp air holds more oxygen. Every cloud has a silver lining.",
        "{team} reports {v} in the bedding[, bottoming out at {min} around {tmin}]. Steady, cool and sensible: the worm equivalent of a library.",
        "Cool and calm at {team} ({v}). If you want faster composting, a slightly warmer spot would help: worm work roughly doubles with every 10 °C warmer.",
        "{team}'s worms are taking it slow at {v}. Nothing wrong with a slow day. Ask any snail."
      ],
      ok: [
        "{team}'s bedding sits at {v}, right inside the 15–25 °C range red wigglers love. The worms are eating, wriggling and minding their own business.",
        "A perfectly pleasant {v} at {team}[, {diff}]. When the temperature is right, worms can eat up to half their own weight in food a day.",
        "{team} holds steady at {v}[, ranging from {min} to {max} today]. Steady temperature means steady composting: just what a worm farmer wants.",
        "Temperature check at {team}: {v}. Comfortable worms make more cocoons, and each cocoon can hold two or three baby worms. Population boom incoming?",
        "No drama at {team} today: the soil is a comfy {v}. Sometimes the best news is boring news.",
        "{team}: {v} and happy. Did you know a worm has no lungs? It breathes through its moist skin, and it does that best when it isn't too hot or too cold. Like now.",
        "The worms at {team} report a comfortable {v}. Their only complaint: the food could be chopped smaller."
      ],
      hi: [
        "{team} is the warm one today at {v}[, peaking at {max} around {tmax}]. Warm worms are busy worms, but keep an eye on it: much hotter and they'd want out.",
        "Things are toasty at {team}: {v}. Composting makes heat (bacteria breaking down food release energy), so a well-fed bin can warm itself up.",
        "{team} runs warm at {v}[, {diff}]. The worms are working faster in the heat. Their metabolism speeds up as it warms, roughly doubling every 10 °C.",
        "Warmest in the neighbourhood: {team} at {v}. If it keeps climbing, fluff up the bedding to let some heat escape.",
        "{team}'s soil reads {v}. Still worm-safe, but sunny windows and radiators are the usual suspects when a bin runs warm. Where is yours?",
        "Hot gossip from {team}: {v} in the bedding. The worms are fine, but they've started moving down toward the cooler bottom layers.",
        "{team} is cooking along nicely at {v}. Not dangerous, just energetic. Food will disappear faster today."
      ],
      xhi: [
        "Emergency at {team}: the bedding has reached {v}. Red wigglers start to suffer above about 30 °C. Move the bin somewhere cooler, add some cool damp bedding, and check the food pile isn't 'hot composting'.",
        "{team} hit {v}[ at {tmax}]. That's dangerous worm territory. A big pile of fresh food can heat up as bacteria feast on it. Spread it out, add bedding, and find some shade.",
        "Too hot! {team} reads {v}. Worms can't sweat. They breathe through damp skin, and heat dries them out. Act today.",
        "{team}'s worms are in a sauna at {v}[, {diff}]. Is the bin in the sun, on a heater, or stuffed with too much food? Find the heat source and fix it.",
        "Breaking from {team}: {v} below ground. In nature, worms escape heat by burrowing deeper; in a bin, they can only go so far. They need you.",
        "The soil at {team} is {v}. At these temperatures worm cocoons stop hatching and adults get stressed. Cool it down and check again tomorrow.",
        "{team} reports {v}. For comparison, that's warmer than a hot summer afternoon. The worms didn't sign up for a tropical holiday. Find the heat and fix it."
      ]
    }
  };
  var S = N.copy.sensors.soil_t;
  S.story.stopped = [
    "Breaking: the soil probe at {team} has stopped talking. Locals suspect the worms have unionised and taken the thermometer hostage. More likely: a loose wire. Check the probe's connection on the board.",
    "The soil thermometer at {team} is missing in action. The DS18B20 probe talks over a single wire, and one wiggly wire is all it takes. Is it still plugged in?",
    "Mysterious silence from {team}'s soil probe. Witnesses report a worm last seen dragging it toward the bottom of the bin. Investigators recommend checking the cable.",
    "{team} no longer knows its own temperature. Scientists say the worms are fine: they don't need a thermometer, they ARE thermometers. The probe, though, needs a look.",
    "The temperature probe at {team} has gone quiet. Theories include: worms using it as a snorkel, a pulled plug, or a lunch-break that got out of hand. Only one way to find out.",
    "Day {bin} of the Great Thermometer Mystery at {team}: the probe used to report and now it doesn't. Detectives, report to the bin with a magnifying glass.",
    "Sources close to the bin say {team}'s soil probe has 'gone off the grid'. It worked before, so something changed. Follow the wire from the probe to the board."
  ];
  S.story.glitch = [
    "{team}'s probe claims the bedding is {v}. If that were true the worms would be well-done. The DS18B20 reads 85 °C when it starts up wrong, and -127 °C when it loses its wire. Check the connection.",
    "Fact check: {team} is not {v}. No worm bin is. Something is up with the probe or its wire, so give it a gentle wiggle and a re-seat.",
    "The thermometer at {team} has started writing fiction: {v}. Good fiction, but fiction. Check the probe, its wire and its resistor.",
    "Scientists at {team} were alarmed to read {v}, then relieved to find the worms perfectly calm. A probe that reports the impossible usually has a loose or wet connection.",
    "{team}'s probe says {v}. The worms say 'no it isn't'. We believe the worms. A loose probe can read nonsense, so check its wire.",
    "Reading of the day from {team}: {v}. That's hotter than a cup of tea, or colder than Antarctica. Either way, it's the probe, not the bin.",
    "{team} reports {v}. Our science desk calls this 'physically unlikely' and recommends unplugging the probe and plugging it back in."
  ];
  S.head.stopped = S.head.stopped; S.head.glitch = S.head.glitch;
  S.brief = {
    xlo: ["The soil is a frosty {v}: the worms are barely moving.", "Below ground it's {v}, worm hibernation territory.", "Soil temp {v}: too cold for busy worms.", "The bedding is down to {v}, so the worms have hit the snooze button.", "A chilly {v} in the soil: move the bin somewhere warmer.", "Soil {v}: the worms would like a blanket.", "Bedding at {v}: the slow lane."],
    lo: ["The soil is on the cool side at {v}.", "Bedding cool at {v}: calm, unhurried worms.", "Soil temp a crisp {v}.", "Down in the bedding it's a cool {v}.", "Cool soil ({v}): slow and steady.", "The soil keeps cool at {v}.", "Soil {v}: jumper weather for worms."],
    ok: ["The soil is a comfy {v}.", "Bedding temperature: just right at {v}.", "Soil {v}: worm-approved.", "The soil sits pleasantly at {v}.", "Soil temp {v}: no complaints.", "Bedding a cosy {v}.", "Soil {v}: Goldilocks would approve."],
    hi: ["The soil is running warm at {v}.", "Bedding toasty at {v}: busy worms.", "Soil temp up at {v}.", "The soil is warm today ({v}).", "Warm bedding ({v}): food will vanish fast.", "Soil {v}: on the warm side.", "The bedding has warmed to {v}."],
    xhi: ["The soil is dangerously hot at {v}! Cool it down.", "Bedding {v}: too hot for worms.", "Soil temp {v}: heat emergency.", "The bedding has hit {v}: find the heat source.", "Soil {v}: the worms need shade.", "Hot soil alert: {v}.", "Bedding {v}: way past worm-comfy."],
    stopped: ["The soil probe has gone quiet: check its wire.", "No soil temperature: the probe stopped answering.", "The soil thermometer is missing in action.", "Soil temp unknown: the probe went silent.", "The soil probe needs a look: it stopped talking.", "Soil probe: radio silence.", "Somebody check the soil probe's cable."],
    glitch: ["The soil probe says {v}, which can't be right.", "Soil temp {v}? The probe is confused.", "The soil probe is reading nonsense ({v}).", "Impossible soil reading ({v}): check the probe.", "The soil probe is making things up ({v}).", "Soil {v}: the probe needs a re-seat.", "The soil probe reports fiction: {v}."]
  };
})((typeof window !== "undefined" ? window : globalThis).News);
