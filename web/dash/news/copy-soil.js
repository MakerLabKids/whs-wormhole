/* Newsroom copy: SOIL TEMPERATURE (the DS18B20 probe in the bedding).
   Tokens: {team} {bin} {v} {min} {max} {avg} {tmin} {tmax} {swing} {yv} {diff}. A clause in [square
   brackets] is left out when a token in it has nothing to say. At least seven of each: one per weekday.
   RULES FOR THESE LINES: a state line says where the reading IS, never where it is going (no rising,
   cooling, warming up: trends belong to copy-events.js, unless the line uses {diff}, which states the
   real change). hi and lo can be RELATIVE (the warmest fifth of an ordinary class: 21.4 against
   20.8 C), so they must read true for 21.4 C and for 26 C alike: "the warm side", never a heat
   wave. Worm behaviour is "tend to", never "they have started". The class's hi is one of the top
   fifth, so never "the warmest bin" as fact.
   The science: red wigglers (Eisenia fetida) are cold-blooded; they are happiest in bedding at
   15-25 C, slow right down below 10 and start to die above about 30. Their metabolism roughly
   doubles for every 10 C warmer (a "Q10" of about 2; one degree is about 7 %). Compost makes its own
   heat: microbes breaking food down can push a pile past 40 C. A DS18B20 says 85 C when it powers up
   wrong and -127 C when it has lost its wire. */
(function (N) {
  N.copy.sensors.soil_t = {
    head: {
      xlo: ["Big Freeze Grips {team}", "Brrr-ing Out the Blankets: {team} at {v}", "{team} Worms Enter Power-Saving Mode", "Ice Age Declared in {team}", "Polar Worm Spotted Near {team}", "{team} Bedding Colder Than a Penguin's Lunchbox", "Slow-Motion Day at {team}: Soil at {v}"],
      lo: ["Cool Customer: {team} at {v}", "{team} Keeps It Cool", "{team}: Cool as a Cucumber", "A Cooler Cup of Bedding at {team}", "{team} Sits at the Cool End", "Unhurried Worms, Cool Bedding at {team}", "Cool Corner Found: {team} at {v}", "{team} Takes the Cool Seat", "{team}: Not Cold, Just Cool"],
      ok: ["Goldilocks Would Approve of {team}", "Just Right: {team} at {v}", "{team} Bedding Hits the Sweet Spot", "Nothing to Report, Which Is the Report, at {team}", "Perfect Worm Weather Forecast for {team}", "{team}: Comfy, Cosy, {v}", "Temperature Behaving Itself at {team}", "Room-Temperature Worms at {team}", "{team}: {v} and No Notes", "Comfort Zone Confirmed at {team}"],
      hi: ["{team} Sits on the Warm Side at {v}", "Is It Just Us, or Is {team} Warm?", "Warm Spot Found at {team}", "Bragging Rights: {team} Runs Warm", "{team}: Warm Side of the Room", "Cosy Corner at {team}: {v}", "{team} Bedding: Warm and Proud", "Sunbathers Wanted at {team}?", "{team} Bedding Holds Warm at {v}", "Warm-Bedding Watch: {team}"],
      xhi: ["HEATWAVE: {team} Soil Reaches {v}", "{team} Worms Report Sauna Conditions", "Red Alert, Red Wigglers: {team} Is Cooking", "{team} Too Hot to Handle", "Worms Would Flee to the Bottom of {team}", "Scorcher at {team}: {v}", "{team} Declares Heat Emergency"],
      stopped: ["Soil Thermometer Vanishes at {team}", "{team} Probe Stops Talking", "The Case of the Silent Thermometer: {team}", "{team} Loses Touch With Its Own Temperature", "Missing: One Soil Probe, Last Seen in {team}", "{team} Temperature Unknown; Worms Unbothered", "Probe Gone Quiet at {team}"],
      glitch: ["{team} Thermometer Reports Impossible {v}", "Worms in {team} Deny Being on Fire", "{team} Probe Has a Wild Imagination", "Fact Check: {team} Is Not {v}", "Thermometer at {team} Takes a Creative Turn", "Scientists Baffled by {team} Reading", "{team} Probe Reads the Sun's Weather by Mistake"]
    },
    story: {
      xlo: [
        "The bedding at {team} is down to {v}. Red wigglers are cold-blooded, so when the soil is this cold they tend to slow almost to a stop: less eating, less wriggling, fewer cocoons. Scientists call it torpor; the worms call it a very long nap. Is the bin by a window or a draughty door?",
        "{team} recorded {v} below ground[, the coldest it got all day at {tmin}]. Below about 10 °C a worm's body chemistry runs in slow motion. A warmer spot in the room could wake the whole crew up.",
        "Cold snap at {team}: {v}. Fun fact while you shiver: a worm's metabolism roughly halves for every 10 degrees colder. Worms this cold are doing the work of half a worm each.",
        "Reporters at {team} measured {v}. Worms can't put on a jumper, so in the cold they tend to cluster and dig deeper. Check the bin isn't sitting on a cold floor.",
        "At {v}, the bedding in {team} is colder than worms like (15–25 °C is their happy range). Food tends to sit uneaten until things warm up. Somebody check the heater and the window.",
        "{team} is in a deep chill at {v}[, {diff}]. Worm cocoons hatch slowly in the cold, so the next generation is waiting for spring. Or for someone to move the bin.",
        "Local worm Gary told the Gazette he 'can't feel his segments'. {team} is reading {v}. A worm has roughly a hundred segments, which is a lot of segments to be cold in."
      ],
      lo: [
        "{team} is on the cool side at {v}[, {diff}]. Worms are cold-blooded, so a cooler bin tends to mean a slightly slower appetite. Go easy on the food.",
        "A cool {v} at {team}. A worm's body temperature is the bedding's temperature, so a cool bin tends to mean calm, unhurried worms.",
        "{team} sits at the cool end at {v}[, {diff}]. Nothing to worry about: the worms' happy range is wide, roughly 15–25 °C. Good sweater weather for invertebrates, if they wore sweaters.",
        "Down at {v}, {team} is cool enough that worms tend to take things slower. Worm work roughly halves for every 10 °C colder, so a degree or two is hard to notice.",
        "{team} reports {v} in the bedding[, bottoming out at {min} around {tmin}]. Cool and sensible: the library of the worm-bin world.",
        "Cool and calm at {team} ({v}). If you want faster composting, a slightly warmer spot would help: worm work roughly doubles with every 10 °C warmer.",
        "At {v}, {team} is cool enough that worms tend to take it slower. Nothing wrong with a slow day. Ask any snail.",
        "{team}'s bedding is {v}: the temperature of a cool classroom, a good cellar or a very relaxed worm.",
        "Forecast for {team}: cool in the bedding ({v}), no chance of anything stormier than a slow lunch.",
        "Cool is not cold. At {v}, {team} is still comfortably above the 10 °C or so where worms really stop. Where is the bin sitting: floor, shelf or windowsill?"
      ],
      ok: [
        "{team}'s bedding sits at {v}, inside the 15–25 °C range red wigglers like. A good place to be.",
        "A pleasant {v} at {team}[, {diff}]. When the temperature is right, worms can eat up to about half their own weight in food a day.",
        "{team} reads {v}[, ranging from {min} to {max} today]. A temperature that stays in the happy range is exactly what a worm farmer wants.",
        "Temperature check at {team}: {v}. Comfortable worms tend to make more cocoons, and each cocoon can hold two to four baby worms. Population boom incoming?",
        "No drama at {team}: the soil is {v}. Sometimes the best news is boring news.",
        "{team}: {v}. Did you know a worm has no lungs? It breathes through its moist skin, and that works best when it's not too hot or too cold. Like now.",
        "If the worms at {team} could file a report on {v}, it would say 'comfortable'. Their only complaint would be that the food could be chopped smaller.",
        "Worms can't make their own heat, so they match the bedding: {v} at {team}. Right now that's a perfectly good temperature to be.",
        "Final score from {team}: soil {v}, worms in their comfort zone, no penalties.",
        "{team} comes in at {v}: not a record, not a worry. Red wigglers are not fussy anywhere between 15 and 25 °C.",
        "A thermometer in the bedding at {team} reads {v}. In worm terms, that is a very nice spring day."
      ],
      hi: [
        "{team} is on the warm side today at {v}[, with {max} at the top of the day around {tmax}]. Still comfortable for worms, who tend to work a little faster the warmer it is, within reason.",
        "Warm-side report from {team}: {v}. Worms are cold-blooded, so their pace follows the bedding. A little warmer tends to mean a little hungrier.",
        "{team} runs on the warm side at {v}[, {diff}]. Worms can't sweat or shiver: the bin's temperature is their temperature.",
        "Quote of the day from a worm at {team}: 'It's a bit warm, but I'm not complaining.' The bedding reads {v}. Worms tend to look for cooler layers somewhere above 25 °C.",
        "Warm spot at {team}: {v}. Sunny windows, radiators and heater vents are the usual suspects when a bin runs a little warm. Where is yours sitting?",
        "Sports desk: {team}'s bedding takes a place at the warm end of the table with {v}. In this league the margins are tenths of a degree and bragging rights are the only prize.",
        "Compost makes its own heat: microbes breaking down food give off energy as they work, so a well-fed bin can sit a little warmer than the room. {team} reads {v}.",
        "Fun maths from {team} ({v}): if a worm's pace roughly doubles for every 10 °C warmer, one degree warmer is only about 7 % faster. A warm bin is a slightly hungrier bin, not a different animal.",
        "Forecast for {team}: warm in the bedding ({v}), with a chance of busy worms and absolutely no chance of snow.",
        "{team} reads {v}, on the warm side but within the 15–25 °C that red wigglers like. No cause for alarm."
      ],
      xhi: [
        "Emergency at {team}: the bedding has reached {v}. Red wigglers start to suffer above about 30 °C. Move the bin somewhere cooler, add some cool damp bedding, and check the food pile isn't 'hot composting'.",
        "{team} reads {v}[ at {tmax}]. That's heading into dangerous worm territory. A big pile of fresh food can heat up as bacteria feast on it. Spread it out, add bedding, and find some shade.",
        "Too hot! {team} reads {v}. Worms can't sweat. They breathe through damp skin, and heat dries them out. Act today.",
        "{team}'s worms would be in a sauna at {v}[, {diff}]. Is the bin in the sun, on a heater, or stuffed with too much food? Find the heat source and fix it.",
        "Breaking from {team}: {v} below ground. In nature, worms escape heat by burrowing deeper; in a bin, they can only go so far. They need you.",
        "The soil at {team} is {v}. In heat like this worm cocoons tend to stop hatching and adults get stressed. Cool it down and check again tomorrow.",
        "{team} reports {v}. That is far warmer than a worm's comfortable 15–25 °C, and they didn't sign up for a tropical holiday. Find the heat and fix it."
      ]
    }
  };
  var S = N.copy.sensors.soil_t;
  S.story.stopped = [
    "Breaking: the soil probe at {team} has stopped talking. Locals suspect the worms borrowed the thermometer for a science project. More likely: a loose wire. Check the probe's connection on the board.",
    "The soil thermometer at {team} is missing in action. The DS18B20 probe talks over a single wire, and one wiggly wire is all it takes. Is it still plugged in?",
    "Mysterious silence from {team}'s soil probe. Rumour has it a worm was seen dragging it toward the bottom of the bin. Investigators recommend checking the cable.",
    "{team} no longer knows its own temperature. Scientists say the worms are probably fine: they don't need a thermometer, they ARE thermometers. The probe, though, needs a look.",
    "The temperature probe at {team} has gone quiet. Theories include: worms using it as a snorkel, a pulled plug, or a lunch-break that got out of hand. Only one way to find out.",
    "The Great Thermometer Mystery at {team}: the probe used to report and now it doesn't. Detectives, report to the bin with a magnifying glass.",
    "Sources close to the bin say {team}'s soil probe has 'gone off the grid'. It worked before, so something changed. Follow the wire from the probe to the board."
  ];
  S.story.glitch = [
    "{team}'s probe claims the bedding is {v}. If that were true the worms would need oven gloves. The DS18B20 reads 85 °C when it starts up wrong, and -127 °C when it loses its wire. Check the connection.",
    "Fact check: {team} is not {v}. No worm bin is. Something is up with the probe or its wire, so give it a gentle wiggle and a re-seat.",
    "The thermometer at {team} has started writing fiction: {v}. Good fiction, but fiction. Check the probe, its wire and its resistor.",
    "Scientists at {team} were alarmed to read {v}, then reassured that worms in a bin like this should be nowhere near it. A probe that reports the impossible usually has a loose or wet connection.",
    "{team}'s probe says {v}. The worms, if asked, would say 'no it isn't'. We believe the worms. A loose probe can read nonsense, so check its wire.",
    "Reading of the day from {team}: {v}. That's hotter than a cup of tea, or colder than Antarctica. Either way, it's the probe, not the bin.",
    "{team} reports {v}. Our science desk calls this 'physically unlikely' and recommends unplugging the probe and plugging it back in."
  ];
  S.head.stopped = S.head.stopped; S.head.glitch = S.head.glitch;
  S.brief = {
    xlo: ["The soil is a frosty {v}: worms tend to barely move at this temperature.", "Below ground it's {v}, worm hibernation territory.", "Soil temp {v}: too cold for busy worms.", "The bedding is down to {v}, so the worms would like the snooze button.", "A chilly {v} in the soil: move the bin somewhere warmer.", "Soil {v}: the worms would like a blanket.", "Bedding at {v}: the slow lane."],
    lo: ["The soil is on the cool side at {v}.", "Bedding cool at {v}: worms tend to be unhurried.", "Soil temp a cool {v}.", "Down in the bedding it's a cool {v}.", "Cool soil ({v}): slow and steady wins the compost.", "The soil keeps cool at {v}.", "Soil {v}: jumper weather for worms.", "Bedding {v}: cool, not cold."],
    ok: ["The soil is a comfy {v}.", "Bedding temperature: just right at {v}.", "Soil {v}: worm-approved.", "The soil sits pleasantly at {v}.", "Soil temp {v}: no complaints.", "Bedding a cosy {v}.", "Soil {v}: Goldilocks would approve."],
    hi: ["The soil is on the warm side at {v}.", "Bedding warm at {v}: worms tend to eat faster.", "Soil temp {v}: warm side of the bunch.", "The soil is warm today ({v}).", "Warm bedding ({v}): a hungrier worm, in theory.", "Soil {v}: on the warm side.", "The bedding sits warm at {v}.", "Soil {v}: cosy, not hot."],
    xhi: ["The soil is dangerously hot at {v}! Cool it down.", "Bedding {v}: too hot for worms.", "Soil temp {v}: heat emergency.", "The bedding has hit {v}: find the heat source.", "Soil {v}: the worms need shade.", "Hot soil alert: {v}.", "Bedding {v}: way past worm-comfy."],
    stopped: ["The soil probe has gone quiet: check its wire.", "No soil temperature: the probe stopped answering.", "The soil thermometer is missing in action.", "Soil temp unknown: the probe went silent.", "The soil probe needs a look: it stopped talking.", "Soil probe: radio silence.", "Somebody check the soil probe's cable."],
    glitch: ["The soil probe says {v}, which can't be right.", "Soil temp {v}? The probe is confused.", "The soil probe is reading nonsense ({v}).", "Impossible soil reading ({v}): check the probe.", "The soil probe is making things up ({v}).", "Soil {v}: the probe needs a re-seat.", "The soil probe reports fiction: {v}."]
  };
})((typeof window !== "undefined" ? window : globalThis).News);
