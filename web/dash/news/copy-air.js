/* Newsroom copy: THE AIR in the bin (the BME280: temperature, humidity and pressure on one chip).
   RULES FOR THESE LINES: a state line says where the reading IS, never where it is going (no rising,
   falling, heating up, drifting: trends belong to copy-events.js, unless the line uses {diff}, which
   states the real change). hi and lo can be RELATIVE (the warmest fifth of an ordinary class), and
   the cut points come from what this building has recorded, so a "low" humidity can still be 70 %
   and a "low" pressure 1019 hPa (above the 1013 standard): write "on the low side for here", never
   "desert" or "storm" for lo and hi; keep the drama for xlo and xhi. Never "the warmest/driest bin"
   as fact (the class's hi is one of the top fifth). Worm behaviour is "tend to".
   The science: warm air holds more water vapour than cold air (about twice as much for every 10 C),
   so humidity and temperature go together. A worm bin is humid (worms and damp food breathe water
   out); 60-90 % is normal. Air pressure is the weight of all the air above us: about 1013 hPa at
   sea level (about 10 tonnes on every square metre), less the higher you go (about 12 hPa less every
   100 m up); low pressure goes with clouds and rain, high with clear skies. Every bin in a building
   shares the building's pressure, so pressure stories are weather stories. The BME280 measures
   pressure with a tiny flexing membrane and humidity with a film that soaks up water and changes
   its electric charge. */
(function (N) {
  var S = N.copy.sensors;
  /* ---------------------------------------------------------------- air temperature */
  S.air_t = {
    head: {
      xlo: ["Arctic Air Over {team}", "{team} Bin Air at {v}: Hats On", "Frost Watch Above {team}'s Bedding", "{team}: Air Cold Enough to Need a Hat", "Cold Front Parks Over {team}", "{team} Sky Report: Bundle Up", "Penguins Feel Right at Home at {team}"],
      lo: ["Cool Air Over {team}", "{team}: A Fresh {v} in the Air", "{team} Keeps Its Cool", "Cooler Air Than Most at {team}", "{team} Air on the Cool Side", "Cool Air, Calm Skies at {team}", "{team}: Slightly Cooler Skies", "Cardigan Weather Above {team}?"],
      ok: ["Fair Weather Above {team}", "{team} Air a Pleasant {v}", "Blue Skies (Metaphorically) Over {team}", "{team}: Air Temperature Behaving", "Mild and Mellow at {team}", "{team} Forecast: Nice", "{team} Air Just Right", "Room-Temperature Skies at {team}"],
      hi: ["Warm Air Over {team}", "{team} Air Sits Warm at {v}", "{team}: Slightly Toasty Air", "Among the Warm Ones: {team}", "{team}: Sunscreen Optional", "Balmy-ish Conditions at {team}", "Warm Air, Cool Head at {team}", "A Warm Spot Above the Bedding at {team}"],
      xhi: ["SCORCHER: {team} Air at {v}", "{team} Bin Turns Greenhouse", "Air Above {team} Too Hot for Comfort", "{team} Heat Warning Issued", "{team}: Tropical Holiday Nobody Asked For", "Sun or Heater? {team} Investigates {v}", "{team} Air Far Too Warm"],
      stopped: ["{team} Air Sensor Abducted?", "Air Sensor Missing at {team}; Aliens Not Ruled Out", "{team} Loses Contact With Its Own Sky", "Houston, {team} Has a Problem", "{team} Weather Station Goes Dark", "Where in the World Is {team}'s Air Sensor?", "{team} Bin Possibly Launched Into Space"],
      glitch: ["{team} Air Sensor Reports {v}. From Mars?", "{team} Sensor Reads Temperature of a Distant Planet", "Air Reading at {team} Defies Physics", "{team} Weather Station Has a Wild Day", "Experts Doubt {team}'s {v}", "{team}: Weather Report Lost in Translation", "Thermometer at {team} Reports From Wrong Planet"]
    },
    story: {
      xlo: [
        "The air in {team}'s bin is a chilly {v}. Cold air above tends to chill the bedding: heat flows from warm things to cold things, and the worms are the warm things. Move the bin away from windows and doors.",
        "{team} recorded {v} in the air[, lowest at {tmin}]. Cold air also holds less water, so check the lid and the bedding.",
        "Brrr. {team}'s air is {v}. Somewhere, a worm is writing a strongly worded letter about the heating.",
        "Air at {team}: {v}[, {diff}]. Is the bin on a windowsill? Glass loses heat fast, especially on winter nights.",
        "{team}'s bin air is {v}. Worms can't shiver to warm up. They rely on their surroundings, so a cold room tends to mean cold worms.",
        "Cold air above {team}: {v}. A lid and a layer of dry shredded paper on top work like a duvet for the bedding below.",
        "The air at {team} is {v}. Cold air sinks, so bins on the floor tend to get the coldest air in the room. Put it up on a shelf."
      ],
      lo: [
        "The air in {team}'s bin is a cool {v}, on the cool side for this bunch. Fine for worms, just not cosy.",
        "{team}: air at {v}[, {diff}]. Cool and fine. Worms care more about steady than about warm.",
        "Cool air above {team} ({v}). Cool air holds less moisture, so the bedding may need the odd spritz.",
        "{team} reports cool air at {v}. Air conditioning, open window, or just a cool corner? Investigate!",
        "A cool {v} in {team}'s air. Fine weather for a worm, as long as the bedding stays above about 15 °C.",
        "The air at {team} is {v}, on the cool side.",
        "{team}: cool air, calm skies. {v} above the bedding, and worms tend to take that in their stride.",
        "Forecast for {team}: {v} in the air, cool but pleasant, with a slight chance of a cardigan.",
        "Cool air at {team} ({v}). A lid keeps the bin's own air from swapping places with the room's, which helps the bedding hold on to its temperature."
      ],
      ok: [
        "The air above {team}'s bedding is a pleasant {v}. Good for worms, good for composting, good for everyone.",
        "{team}'s air: {v}[, between {min} and {max} today]. Air at this temperature is kind to the bedding underneath.",
        "Mild conditions at {team} ({v}). If only every weather forecast were this nice.",
        "{team}: air {v}[, {diff}]. Room temperature is worm temperature, which is lucky.",
        "Nothing to see here: {team}'s air sits at a comfortable {v}.",
        "{team}'s air temperature is {v}. The air sensor also measures pressure and humidity. It's a whole weather station in a chip smaller than your fingernail.",
        "Pleasant {v} at {team}. Worms don't have to think about the weather in a bin like this, which is the best kind of weather.",
        "Weather report for {team}: {v}, no wind, no rain, one very small sky with a lid on it."
      ],
      hi: [
        "The air in {team}'s bin is on the warm side at {v}[, with {max} at the top of the day around {tmax}]. Warm air rises, so the top of the bin tends to get the warmest air.",
        "{team}'s air is on the warm side at {v}. Is the sun coming through a window? Sunlight through glass traps heat (it's the greenhouse effect, in a bin).",
        "Warm air at {team}: {v}[, {diff}]. Warm air holds more water, so the bin may feel muggier.",
        "{team}'s air reads {v}. Composting itself makes a little heat. Lots of food means lots of busy bacteria, and they give off warmth.",
        "Toasty-ish at {team}: {v}. Nothing to worry about, but keep an eye on the bedding temperature too.",
        "The air at {team} reads {v}. Radiators, sunny windows and computers all give off heat. Who's the neighbour near your bin?",
        "{team}: {v} in the air, on the warm side. The worms, if asked, would say the beach can wait.",
        "Sports desk: {team} takes the warm end of the table with {v} in the air. The margins are tiny, and the only prize is bragging rights.",
        "Fun fact from {team} ({v}): warm air holds more water than cool air, about twice as much for every 10 °C. That's why a warm bin can feel damper."
      ],
      xhi: [
        "The air in {team}'s bin has reached {v}. That's too hot. Heat from above can cook the top layer of bedding. Move the bin out of the sun or away from the heater today.",
        "{team} hit {v}[ at {tmax}]. A closed bin in sunlight works like a car on a sunny day: heat gets in and can't get out. Shade it and open the lid a crack.",
        "Heat warning at {team}: {v}. Worms tend to dive to the bottom of the bin to escape heat. Help them out and cool things down.",
        "{team}'s air temperature is {v}[, {diff}]. Hot air holds lots of water and then drops it as condensation when it cools: expect a wet lid.",
        "Scorching {v} at {team}. Fact: worms are cold-blooded, so their bodies end up the same temperature as their surroundings. Ouch.",
        "{team} reads {v}. Somebody check the radiator. And the window. And whether someone left the bin on top of a laptop.",
        "{team}'s air is {v}: too hot for comfort. Cool, shaded, steady is what worms want."
      ]
    }
  };
  var A = S.air_t;
  A.story.stopped = [
    "The air sensor on {team} has gone dark. Local worms report a bright light, a humming noise, and then nothing. Scientists say a loose wire is more likely than alien abduction, but they haven't ruled anything out. Check the sensor's four wires.",
    "Has {team}'s bin been launched into space? Its air sensor stopped answering, and in space there IS no air to measure: no temperature in the usual sense, no humidity, and zero pressure. More likely, the sensor's plug wiggled loose.",
    "{team}'s weather station has stopped reporting. Some say it's taking a long nap. Others say the I²C wires (the two signal wires the sensor talks on) came undone. Go and look.",
    "Houston, we have a problem: {team}'s air sensor went silent. On the International Space Station, astronauts check their air sensors every day. Your bin deserves the same.",
    "Missing: one air sensor, last seen measuring the sky above {team}. Answers to 'BME280'. If found, please reconnect to the board.",
    "Rumours swirl at {team}: the air sensor has been carried off by a squadron of fruit flies. The truth is usually duller: a loose wire, or a sensor that got bumped. It worked before, so it can work again.",
    "{team} has lost its sky. The air sensor that measured temperature, humidity and pressure has stopped talking. Theories include time travel, a black hole, and a wobbly connector. Start with the connector."
  ];
  A.story.glitch = [
    "{team}'s air sensor says {v}. That's the weather on a different planet. Venus is about 460 °C, Mars about -60 °C. Our bins are on Earth, so check the sensor's connection.",
    "Reading from {team}: {v}. Either the bin has moved to Antarctica or the Sahara, or the sensor is confused. Re-seat its plug.",
    "{team} reports an air temperature of {v}. Our science desk notes that this would be quite a story, if it were true. It isn't. Check the sensor.",
    "The air sensor at {team} is reporting {v}. Sensors that lose their wire mid-sentence sometimes say strange numbers. Give it a fresh connection.",
    "{team} claims {v} in the air. The worms, who live there, disagree. Check the sensor.",
    "Weather alert from {team}: {v}! Correction: weather alert from {team}'s imagination. The sensor needs a look.",
    "{team}'s air reading ({v}) has been referred to our Department of Highly Unlikely Things. The sensor is the suspect."
  ];
  A.brief = {
    xlo: ["The air is cold at {v}.", "Air {v}: very cold for a worm bin.", "Bin air a frosty {v}.", "Air temp {v}: move away from the window.", "Chilly air: {v}.", "The air above is {v}, too cold.", "Air {v}: brrr."],
    lo: ["The air is cool at {v}.", "Air on the cool side ({v}).", "Bin air {v}: cool and calm.", "Cool air ({v}).", "Air temp a cool {v}.", "The air is a cool {v}.", "Air {v}: cardigan weather."],
    ok: ["The air is a pleasant {v}.", "Air {v}: just right.", "Bin air a mild {v}.", "Air temp {v}: no complaints.", "The air sits at {v}.", "Air {v}: fair weather.", "Mild air ({v})."],
    hi: ["The air is on the warm side at {v}.", "Air {v}: a touch warm.", "Bin air a toasty-ish {v}.", "Warm air ({v}).", "Air temp {v}: warm side.", "The air is warm today: {v}.", "Air {v}: balmy-ish."],
    xhi: ["The air is far too hot at {v}!", "Air {v}: shade the bin now.", "Hot air alert: {v}.", "Air temp {v}: too hot.", "The air is at {v}: too hot.", "Air {v}: greenhouse conditions.", "Air {v}: scorching."],
    stopped: ["The air sensor has gone silent.", "No air readings: check the air sensor.", "The air sensor is missing in action.", "Air sensor: radio silence.", "Air sensor stopped answering.", "Where did the air sensor go?", "The air sensor needs a look."],
    glitch: ["The air sensor says {v}: unlikely.", "Air reading {v}? The sensor is confused.", "Air sensor reads nonsense ({v}).", "Impossible air reading ({v}).", "Air sensor needs a re-seat ({v}).", "Air {v}? Not on this planet.", "Air sensor making things up ({v})."]
  };


  /* ---------------------------------------------------------------- humidity */
  S.air_h = {
    head: {
      xlo: ["{team} Air Drier Than a Desert", "Humidity Crash at {team}: {v}", "{team} Worms Feel Thirsty Just Looking Around", "Bone-Dry Air Over {team}", "{team}: Lip Balm Sales Soar", "Desert Winds Blow Through {team}", "{team} Humidity Sits at the Floor: {v}"],
      lo: ["Drier Air at {team}", "{team} Humidity at {v}: On the Low Side", "{team} Air on the Thirsty Side", "{team}: Crisp-ish Air", "Slightly Dry Spell Above {team}", "{team}: Less Humid Than Most", "{team} Air Could Use a Mist", "A Little Less Rainforest at {team}"],
      ok: ["Humidity Just Right at {team}", "{team} Air Comfortably Damp", "Tropical but Pleasant at {team}", "{team}: {v} Humidity, Zero Complaints", "{team} Hits Humidity Sweet Spot", "Muggy in a Good Way at {team}", "{team} Air: Worm-Approved"],
      hi: ["Muggy Days at {team}", "{team} Humidity Sits at {v}", "Rainforest Conditions at {team}", "{team}: Air You Can Almost Drink", "{team}: Humid Side of the Class", "Steamy-ish Times at {team}", "{team} Lid Could Be Fogging", "{team}: A Small Rainforest at {v}", "Mist Report: {team} Air Is Damp"],
      xhi: ["CLOUD NEARLY FORMS INSIDE {team}", "{team} Humidity Near the Maximum", "Drip Watch Over {team}", "{team} Air Can Hold Hardly Any More", "Condensation Watch at {team}", "{team} Declared Indoor Rainforest", "Drip Drip Drip at {team}?", "Sauna-Level Humidity at {team}"],
      stopped: ["{team} Humidity Sensor Lost", "{team} Can't Feel the Air", "Humidity Mystery at {team}", "{team}'s Weather Station Silent", "{team} Air Sensor Vanishes"],
      glitch: ["{team} Humidity Reads {v}: Impossible", "{team} Sensor Measures the Wrong Planet's Air", "Humidity at {team} Off the Charts (Literally)", "{team} Air Sensor Confused", "{team} Reports {v} Humidity, Physics Objects"]
    },
    story: {
      xlo: [
        "The air in {team}'s bin is only {v} humid. Dry air pulls moisture out of everything, including worm skin. Close the lid and mist the bedding.",
        "{team}'s humidity is {v}[, {diff}]. Air this dry will dry the bedding from the top down. A lid is the cheapest fix there is.",
        "Desert conditions at {team}: {v} humidity. Worms lose water through their skin all the time, and dry air makes them lose it faster.",
        "{team} reads {v} relative humidity. 'Relative' means compared with the most water the air could hold at this temperature, and right now it's nowhere near.",
        "Bone-dry air at {team} ({v}). Heated classrooms in winter are often this dry. Heaters warm the air without adding any water.",
        "{team}'s air is at {v} humidity. Is the lid off? Open bins lose their damp air to the room in minutes.",
        "Humidity at the floor in {team}: {v}. The worms would like their rainforest back, please."
      ],
      lo: [
        "{team}'s air is on the dry side for a worm bin at {v} humidity. Keep the lid on and check the bedding is damp.",
        "Humidity {v} at {team}[, {diff}]. A worm bin often sits above 70 %, so a lower number means it's trading water with the room.",
        "{team} is less humid than most at {v}. A little more damp bedding would help.",
        "Drier air at {team} ({v}). Air gets drier when it warms up: same water, more room for it.",
        "{team} reports {v} humidity. Not dangerous, just a bit thirsty.",
        "The air at {team} is {v} humid. Worms don't mind much, but the bedding might.",
        "{team}: {v} humidity. Time to check the lid fits.",
        "Humidity {v} at {team}: not a desert, but not quite a rainforest either. Think 'cloudy day in a greenhouse'.",
        "Forecast for {team}: {v} humidity, a dry-ish outlook for a worm bin, with a mild chance of spray bottles.",
        "{team} sits at {v}. For a place where the residents breathe through their skin, a slightly drier day is worth a glance at the bedding.",
        "Air facts from {team}: at {v} humidity the air has room for more water, so the bedding gives some up. Closing the lid slows that down."
      ],
      ok: [
        "The air in {team}'s bin is a comfortable {v} humid. Damp food and damp worms breathe water out, which keeps a closed bin humid.",
        "{team}'s humidity sits at {v}[, between {min} and {max} today]. Worm-friendly.",
        "Humidity {v} at {team}[, {diff}]. Just the kind of damp air worm skin likes.",
        "{team}: {v} humidity. Fun fact: a closed worm bin is a tiny water cycle. Water evaporates from food and bedding, then condenses on the lid.",
        "Comfortably humid at {team} ({v}). Worm skin stays moist without having to work at it.",
        "{team} reports {v} humidity: rainforest-ish, in a good way.",
        "Nothing to report from {team}'s humidity ({v}), and nothing to report is good news."
      ],
      hi: [
        "{team}'s air is muggy at {v} humidity. That's normal for a busy bin, but watch for water collecting on the lid.",
        "Humidity {v} at {team}[, {diff}]. Very damp air often means the bedding is damp too. Check it.",
        "{team} is on the humid side at {v}. Lots of watery food? Fruit and vegetables are mostly water, and it has to go somewhere.",
        "Steamy-ish at {team}: {v} humidity. When the air can't hold any more water, it condenses. That's how clouds work, and also how bin lids get wet.",
        "{team}: {v} humidity. If the lid is dripping, leave it open a crack for an hour to let some damp air escape.",
        "Rainforest report from {team}: {v}. Real rainforests sit around 80–90 % humidity, so a bin in that range is playing in the same league.",
        "The air in {team} is a sticky {v}. The worms might like it. The lid's paperwork doesn't.",
        "Weather desk for {team}: {v} humidity, muggy with a chance of lid-fog. Please carry an invisible umbrella.",
        "Science note from {team} ({v}): worms breathe through their skin, and damp air makes that easy. A humid bin is a comfortable one, as long as the bedding also has air spaces.",
        "Humidity {v} at {team}: the air has a lot of water in it, which is how worm bins work. Just keep an eye on the lid."
      ],
      xhi: [
        "{team}'s humidity is {v}: the air is nearly saturated. It can hold hardly any more water, so expect drips on the lid. Add dry shredded paper and let the bin breathe.",
        "Drip watch at {team} ({v} humidity): water evaporates from the warm bedding, rises and condenses on the cooler lid. A whole water cycle in one bin.",
        "{team} reads {v} humidity[, {diff}]. Bedding this damp tends to lose its air pockets. Fluff it up and add something dry.",
        "Almost maxed out: {team} at {v}. At 100 % humidity the air is at its 'dew point' and water appears as droplets. That's what fog is!",
        "{team} has the makings of an indoor cloud ({v} humidity). Prop the lid open a little and add dry cardboard.",
        "Condensation warning at {team}: {v}. Very damp air usually means very damp bedding below.",
        "{team}'s air is about as wet as air gets ({v}). The worms may be fine, but the bedding might not be. Check for puddles.",
        "It's humid enough at {team} ({v}) that the lid could be sweating. A bin like this is a tiny rainforest, and rainforests need the odd gap for fresh air.",
        "Forecast for {team}: {v} humidity, thick fog under the lid, drips later on. Bring a cloth to wipe it and some dry paper to mix in."
      ]
    }
  };
  var H = S.air_h;
  H.story.stopped = A.story.stopped; H.story.glitch = [
    "{team}'s humidity reads {v}. Relative humidity can't go below 0 or above 100 %, so the sensor is confused. Check its connection.",
    "The humidity sensor at {team} reports {v}, which isn't how air works. Re-seat the sensor's plug.",
    "{team}: humidity {v}? Our science desk is calling this a sensor hiccup.",
    "{team}'s humidity reading has broken the laws of physics ({v}). The sensor needs a look.",
    "{team} claims {v} humidity. The worms say the air feels normal."
  ];
  H.brief = {
    xlo: ["Humidity very low at {v}.", "Air bone-dry ({v} humidity).", "Humidity {v}: close the lid.", "Desert-dry air: {v}.", "Humidity {v}: the bin may be drying out.", "Very dry air ({v}).", "Humidity at the floor: {v}."],
    lo: ["Humidity on the low side ({v}).", "Drier air: {v} humidity.", "Humidity {v}: keep the lid on.", "Air a bit dry for a worm bin ({v}).", "Humidity {v}: below the bin's usual.", "Humidity {v}: thirsty air.", "Slightly dry air ({v})."],
    ok: ["Humidity a comfy {v}.", "Air nicely humid ({v}).", "Humidity {v}: worm-perfect.", "Damp air, just right ({v}).", "Humidity {v}: no complaints.", "Pleasantly humid ({v}).", "Humidity at a worm-friendly {v}."],
    hi: ["Humidity high at {v}.", "Muggy air ({v}).", "Humidity {v}: watch the lid.", "Steamy-ish air: {v}.", "Humidity {v}: damp side.", "Air very damp ({v}).", "Humidity {v}: rainforest mode."],
    xhi: ["Humidity near the maximum at {v}!", "Drips likely in the bin ({v}).", "Humidity {v}: condensation alert.", "Air nearly saturated ({v}).", "Humidity {v}: add dry bedding.", "Cloud nearly forming in the bin ({v}).", "Humidity {v}: dripping lid?"],
    stopped: ["The humidity sensor went quiet.", "No humidity reading.", "Humidity: sensor missing.", "Humidity unknown today.", "The humidity sensor needs a look.", "Humidity sensor stopped.", "Humidity: radio silence."],
    glitch: ["Humidity reads {v}: impossible.", "Humidity sensor confused ({v}).", "Humidity {v}? Not possible.", "Odd humidity reading ({v}).", "Humidity sensor hiccup ({v}).", "Humidity {v}: check the sensor.", "Humidity reading off the charts ({v})."]
  };


  /* ---------------------------------------------------------------- pressure (weather) */
  S.air_p = {
    head: {
      xlo: ["Low-Pressure System Parks Over {team}", "Barometer at {team} Reads Low: {v}", "{team} Barometer Says Check the Forecast", "Low-Pressure Day at {team}", "{team} Weather Desk: Maybe Bring an Umbrella", "Something Cloudy Is Brewing Over {team}?", "{team} Pressure Sits Low at {v}"],
      lo: ["Clouds Might Gather Over {team}", "{team} Pressure on the Low Side: {v}", "Slightly Unsettled Skies Above {team}", "{team} Barometer Leans Toward Rain", "{team}: Umbrella Weather, Maybe?", "Low-ish Pressure Lounging Over {team}", "{team} Barometer Takes a Low Seat", "{team}: A Lighter Sky Than Usual"],
      ok: ["Steady Skies Over {team}", "{team} Barometer: All Calm", "{team} Pressure Normal at {v}", "Nothing Brewing Over {team}", "{team}: Fair and Settled", "Calm Weather Above {team}", "{team} Air Pressure Keeps Its Cool"],
      hi: ["High Pressure, Clear Skies for {team}?", "{team} Barometer Reads {v}", "Settled Weather Over {team}", "{team}: Sunglasses Weather?", "High-Pressure Day at {team}", "{team} Barometer on the High Side", "Blue Skies Forecast for {team}?", "{team}: The Air Is a Bit Heavier Today", "{team} Barometer Stands Tall at {v}"],
      xhi: ["High Pressure at {team}: {v}", "{team} Barometer Is Sky-High", "Mighty Pressure: {team} at {v}", "{team} Under a Dome of Air", "Rock-Solid Weather Over {team}", "{team} Pressure Near the Top of the Scale", "{team}: The Air Is Heavy Today", "Big High Over {team}", "Heavy-Air Day at {team}"],
      stopped: ["{team} Barometer Goes Missing", "{team} Weather Station Lost", "{team} Can't Feel the Weather", "Pressure Sensor Silent at {team}", "{team} Air Sensor Vanishes"],
      glitch: ["{team} Pressure Reads {v}: Up a Mountain?", "{team} Barometer Reports From Space", "{team} Pressure Defies Gravity", "Experts Question {team} Barometer", "{team} Air Pressure: Not Possible"]
    },
    story: {
      xlo: [
        "The barometer at {team} reads {v}, low for this building. Low pressure goes with clouds and unsettled weather, so it's worth a look out of the window.",
        "{team} reads {v}, on the very low side of what we've seen here[, {diff}]. Low pressure means rising air, and rising air makes clouds and rain. Your bin is a weather station.",
        "Weather watch at {team}: {v}. Air pressure is the weight of all the air above you, about ten tonnes on every square metre. Today there's a little less of it.",
        "{team}'s pressure is {v}, low for here. Sailors used barometers like this one to read the weather before radar existed.",
        "Low, low, low: {team} at {v}. Every bin in the building shares the same air, so this is the whole building's weather, not just {team}'s.",
        "{team} reports {v}. Worms don't have barometers, though some scientists think they can sense the vibrations of rain on the ground.",
        "The air over {team} is on the light side today ({v}). Does it feel unsettled outside? Compare with tomorrow."
      ],
      lo: [
        "{team}'s barometer reads {v}, low for this building. Low pressure tends to go with cloudier, more unsettled weather.",
        "Pressure {v} at {team}[, {diff}]. Low pressure brings clouds; high pressure brings clear skies.",
        "{team}: {v}. Air pressure changes with the weather and with height: about 12 hPa less for every 100 m you climb.",
        "Low-ish pressure at {team} ({v}). Check the window. Is it cloudy?",
        "{team} reads {v}. Every bin in the building should read about the same. If yours doesn't, the sensor may need calibrating!",
        "The barometer at {team} sits at {v}, on the low side for here. Science homework: does it rain tomorrow?",
        "{team}: {v}, a little lower than we're used to. Low pressure is a hint, not a promise: check the sky before you cancel the picnic.",
        "Weather desk for {team}: {v}, a slightly lighter sky than usual, with a hint of clouds on the way. A barometer can't promise rain, only suggest it.",
        "{team} reads {v}. A reading that is a bit below usual is the barometer's polite way of saying 'maybe take a coat'."
      ],
      ok: [
        "{team}'s barometer reads {v}, normal air pressure for around here. Settled weather.",
        "Air pressure at {team}: {v}[, {diff}]. Normal pressure at sea level is about 1013 hPa. How does yours compare?",
        "Calm skies at {team} ({v}). Air presses on everything all the time; we just don't feel it because our bodies push back the same amount.",
        "{team}: {v}. Middling pressure means middling weather.",
        "The barometer at {team} says {v}. Nothing brewing.",
        "{team} reads {v}. Fun fact: the BME280 measures pressure with a tiny membrane that bends as the air pushes on it.",
        "Pressure check at {team}: {v}. All quiet on the weather front."
      ],
      hi: [
        "{team}'s barometer reads {v}, higher than usual for this building. High pressure tends to go with clear, dry weather.",
        "Pressure {v} at {team}[, {diff}]. Sinking air under high pressure stops clouds forming. Sunny skies?",
        "{team}: {v}. High-pressure days are often cold on winter nights: clear skies let heat escape into space.",
        "Clear-sky pressure at {team} ({v}). Look outside and check: blue sky?",
        "{team} reads {v}. The whole building shares this air, so every bin should show about the same. Check a neighbour.",
        "High pressure over {team}: {v}. Great weather for kites. Less great for worms hoping for rain, but worms in a bin don't need rain.",
        "{team}'s barometer reads {v}. Settled weather, usually.",
        "Air is heavier today at {team}: {v}. Every square metre of floor is carrying about ten tonnes of air, and we feel none of it because our insides push back.",
        "Sports desk: {team}'s barometer takes a high seat at {v}. In this league, higher means clearer skies, not better worms.",
        "Weather desk for {team}: {v}, a tall column of air overhead, with sunshine likely and clouds on holiday.",
        "{team} reads {v}, a little above the usual here. Forecasters call this the 'settled weather' side of the dial."
      ],
      xhi: [
        "{team} reads {v}: high air pressure. Sinking air under a big high-pressure system tends to bring clear skies and calm weather.",
        "High-pressure territory at {team}: {v}[, {diff}]. All that air pressing down is why high-pressure days often feel still.",
        "{team}'s barometer is high at {v}. Weather forecasters call a big, slow high a 'blocking high': it can sit for days.",
        "{team}: {v}. If every bin reads this high, it's the weather. If only yours does, it's the sensor.",
        "Big high over {team} ({v}). Expect calm, dry, clear weather. Or a sensor that needs calibrating.",
        "{team} reports {v}. Air molecules are packed a bit tighter today. They're still invisible, though.",
        "The air is heavy at {team}: {v}. That's well above the 1013 hPa 'standard' and a good day for a barometer to feel important.",
        "Quote from a barometer at {team}: 'Nothing ever happens up here.' It reads {v}. Weather reporters call a high like this fair, settled and a bit boring.",
        "Sports desk: {team} stands tall at {v}. In the Pressure Cup, this is a podium finish, and the prize is a very clear sky.",
        "Forecast for {team}: pressure {v}, clear skies likely, light winds, and not a cloud in a very small sky.",
        "{team}'s barometer reads {v}: a heavy blanket of air, about ten tonnes on every square metre. Good thing worms and humans are made to push back."
      ]
    }
  };
  var P = S.air_p;
  P.story.stopped = A.story.stopped; P.story.glitch = [
    "{team}'s pressure reads {v}. That's the pressure on top of a very tall mountain, or deep under the sea. The bin is neither. Check the sensor.",
    "The barometer at {team} says {v}, which would make our ears pop. The sensor needs a look.",
    "{team} reports {v} air pressure. Our weather desk suspects the sensor, not the weather.",
    "{team}'s pressure reading ({v}) is the kind you'd get in a spaceship. Re-seat the sensor's plug.",
    "Impossible pressure at {team}: {v}. Air doesn't do that indoors."
  ];
  P.brief = {
    xlo: ["Pressure low at {v}: clouds likely?", "Barometer low ({v}).", "Pressure {v}: unsettled.", "Low pressure ({v}).", "Pressure {v}: maybe an umbrella.", "Barometer at {v}: low for here.", "Pressure {v}: a lighter sky."],
    lo: ["Pressure a little low ({v}).", "Barometer on the low side ({v}).", "Pressure {v}: clouds possible.", "Lowish pressure ({v}).", "Pressure {v}: unsettled-ish.", "Barometer at {v}, a bit low.", "Pressure {v}: lighter than usual."],
    ok: ["Pressure steady at {v}.", "Barometer normal ({v}).", "Pressure {v}: settled weather.", "Calm pressure ({v}).", "Pressure {v}: all quiet.", "Barometer at {v}, normal.", "Pressure {v}: fair."],
    hi: ["Pressure up at {v}: clear skies?", "Barometer on the high side ({v}).", "Pressure {v}: fair weather.", "High pressure ({v}).", "Pressure {v}: settled.", "Barometer at {v}, high.", "Pressure {v}: a heavier sky."],
    xhi: ["Pressure high at {v}.", "Barometer sky-high ({v}).", "Pressure {v}: rock-steady weather.", "High pressure ({v}).", "Pressure {v}: calm and clear.", "Barometer at {v}, very high.", "Pressure {v}: heavy air."],
    stopped: ["The barometer went quiet.", "No pressure reading.", "Pressure: sensor missing.", "Barometer stopped answering.", "Pressure unknown today.", "Barometer: radio silence.", "Pressure sensor needs a look."],
    glitch: ["Pressure reads {v}: not possible indoors.", "Barometer confused ({v}).", "Pressure {v}? Check the sensor.", "Odd pressure reading ({v}).", "Barometer hiccup ({v}).", "Pressure {v}: sensor trouble.", "Pressure off the charts ({v})."]
  };

  // two more of each, so every list has seven (one per weekday)
  H.head.stopped.push("{team} Air Goes Off the Radar", "Who Took {team}'s Weather?");
  H.head.glitch.push("{team} Humidity: Error 404, Air Not Found", "{team} Reads {v}. Ask Again Later.");
  P.head.stopped.push("{team} Weather Desk Unplugged", "{team} Barometer on Holiday");
  P.head.glitch.push("{team}: Barometer Thinks It's on Everest", "{team} Pressure Report Rejected by Editor");
  H.story.glitch.push("Humidity at {team}: {v}. The film inside the sensor that soaks up water may be confused, or the wire may be loose.", "{team} reports {v} humidity. If the air were really like that, we'd all have noticed.");
  P.story.glitch.push("{team} says the air pressure is {v}. At that pressure, water would boil at a very odd temperature. It doesn't, so check the sensor.", "Pressure {v} at {team}: the editor sent this one back to the sensor with a red pen.");
})((typeof window !== "undefined" ? window : globalThis).News);
