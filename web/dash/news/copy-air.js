/* Newsroom copy: THE AIR in the bin (the BME280: temperature, humidity and pressure on one chip).
   The science: warm air holds more water vapour than cold air (about twice as much for every 10 C),
   so humidity and temperature go together. A worm bin is humid (worms and damp food breathe water
   out); 60-90 % is normal. Air pressure is the weight of all the air above us: about 1013 hPa at
   sea level, less the higher you go (about 12 hPa less every 100 m up); falling pressure often
   means rain is coming. Every bin in a room shares the room's pressure, so pressure stories are
   weather stories. The BME280 measures pressure with a tiny flexing membrane and humidity with a
   film that soaks up water and changes its electric charge. */
(function (N) {
  var S = N.copy.sensors;
  /* ---------------------------------------------------------------- air temperature */
  S.air_t = {
    head: {
      xlo: ["Arctic Air Sweeps Over {team}", "{team} Bin Air Hits {v}: Hats On", "Frost Warning Above {team}'s Bedding", "{team}: Air So Cold the Worms Can See Their Breath", "Cold Front Parks Over {team}", "{team} Sky Report: Freezing", "Penguins Apply for Residency at {team}"],
      lo: ["Cool Air Over {team}", "{team}: A Fresh {v} in the Air", "{team} Keeps Its Cool", "Breezy Conditions at {team}", "{team} Air on the Chilly Side", "Light Jacket Weather Above {team}", "{team}: Coolest Air in Class"],
      ok: ["Fair Weather Above {team}", "{team} Air a Pleasant {v}", "Blue Skies (Metaphorically) Over {team}", "{team}: Air Temperature Behaving", "Mild and Mellow at {team}", "{team} Forecast: Nice", "{team} Air Just Right"],
      hi: ["Warm Air Rising at {team}", "{team} Air Heats Up to {v}", "Summer Comes Early to {team}", "{team} Tops the Class for Warm Air", "{team}: Sunscreen Optional", "Balmy Breezes at {team}", "Is That a Heatwave Over {team}?"],
      xhi: ["SCORCHER: {team} Air Hits {v}", "{team} Bin Turns Greenhouse", "Air Above {team} Too Hot to Breathe Easy", "{team} Heat Warning Issued", "{team}: Tropical Holiday Nobody Asked For", "Sun or Heater? {team} Investigates {v}", "{team} Air Boiling Over"],
      stopped: ["{team} Air Sensor Abducted?", "Air Sensor Missing at {team}; Aliens Not Ruled Out", "{team} Loses Contact With Its Own Sky", "Houston, {team} Has a Problem", "{team} Weather Station Goes Dark", "Where in the World Is {team}'s Air Sensor?", "{team} Bin Possibly Launched Into Space"],
      glitch: ["{team} Air Sensor Reports {v}. From Mars?", "{team} Sensor Reads Temperature of a Distant Planet", "Air Reading at {team} Defies Physics", "{team} Weather Station Has a Wild Day", "Experts Doubt {team}'s {v}", "{team}: Weather Report Lost in Translation", "Thermometer at {team} Reports From Wrong Planet"]
    },
    story: {
      xlo: [
        "The air in {team}'s bin is a chilly {v}. Cold air above means cold bedding soon: heat flows from warm things to cold things, and the worms are the warm things. Move the bin away from windows and doors.",
        "{team} recorded {v} in the air[, lowest at {tmin}]. Cold air also holds less water, so the bedding may dry out faster. Check the lid.",
        "Brrr. {team}'s air is {v}. Somewhere, a worm is writing a strongly worded letter about the heating.",
        "Air at {team}: {v}[, {diff}]. Is the bin on a windowsill? Glass loses heat fast, especially on winter nights.",
        "{team}'s bin air is down to {v}. Worms can't shiver to warm up. They rely on their surroundings, so a cold room means cold worms.",
        "Cold snap above {team}: {v}. A lid and a layer of dry shredded paper on top work like a duvet for the bedding below.",
        "The air at {team} is {v}. Cold air sinks, so bins on the floor get the coldest air in the room. Put it up on a shelf."
      ],
      lo: [
        "The air in {team}'s bin is a cool {v}, one of the cooler bins in class. Fine for worms, just not cosy.",
        "{team}: air at {v}[, {diff}]. Cool and steady. Worms prefer steady over warm.",
        "Cool air above {team} ({v}). Cool air holds less moisture, so the bedding may need the odd spritz.",
        "{team} reports cool air at {v}. Air conditioning, open window, or just a cool corner? Investigate!",
        "A brisk {v} in {team}'s air. Fine weather for a worm, as long as the bedding stays above about 15 °C.",
        "The air at {team} is {v}, on the cool side of the class today.",
        "{team}: cool air, calm worms. {v} and steady."
      ],
      ok: [
        "The air above {team}'s bedding is a pleasant {v}. Good for worms, good for composting, good for everyone.",
        "{team}'s air: {v}[, between {min} and {max} today]. Steady air means steady bedding temperature underneath.",
        "Mild conditions at {team} ({v}). If only every weather forecast were this nice.",
        "{team}: air {v}[, {diff}]. Room temperature is worm temperature, which is lucky.",
        "Nothing to see here: {team}'s air sits at a comfortable {v}.",
        "{team}'s air temperature is {v}. The air sensor also measures pressure and humidity. It's a whole weather station in a chip smaller than your fingernail.",
        "Pleasant {v} at {team}. The worms are too busy eating to notice the weather, which is the best kind of weather."
      ],
      hi: [
        "The air in {team}'s bin is warm at {v}[, peaking at {max} around {tmax}]. Warm air rises, so the top of the bin gets the warmest air.",
        "{team} is the class's warm spot at {v}. Is the sun coming through a window? Sunlight through glass traps heat (it's the greenhouse effect, in a bin).",
        "Warm air at {team}: {v}[, {diff}]. Warm air holds more water, so the bin may feel muggy.",
        "{team}'s air hits {v}. Composting itself makes a little heat. Lots of food means lots of busy bacteria, and they give off warmth.",
        "Toasty at {team}: {v}. Fine for now, but keep an eye on the bedding temperature too.",
        "The air at {team} reads {v}. Radiators, sunny windows and computers all give off heat. Who's the culprit near your bin?",
        "{team}: warm and getting warmer at {v}. The worms say the beach can wait."
      ],
      xhi: [
        "The air in {team}'s bin has reached {v}. That's too hot. Heat from above will cook the top layer of bedding. Move the bin out of the sun or away from the heater today.",
        "{team} hit {v}[ at {tmax}]. A closed bin in sunlight works like a car on a sunny day: heat gets in and can't get out. Shade it and open the lid a crack.",
        "Heat warning at {team}: {v}. The worms will dive to the bottom of the bin to escape. Help them out and cool things down.",
        "{team}'s air temperature is {v}[, {diff}]. Hot air holds lots of water and then drops it as condensation when it cools: expect a wet lid.",
        "Scorching {v} at {team}. Fact: worms are cold-blooded, so their bodies end up the same temperature as their surroundings. Ouch.",
        "{team} reads {v}. Somebody check the radiator. And the window. And whether someone left the bin on top of a laptop.",
        "{team}'s air is {v}: officially too hot for comfort. Cool, shaded, steady is what worms want."
      ]
    }
  };
  var A = S.air_t;
  A.story.stopped = [
    "The air sensor on {team} has gone dark. Local worms report a bright light, a humming noise, and then nothing. Scientists say a loose wire is more likely than alien abduction, but they haven't ruled anything out. Check the sensor's four wires.",
    "Has {team}'s bin been launched into space? Its air sensor stopped answering, and in space there IS no air to measure: no temperature in the usual sense, no humidity, and zero pressure. More likely, the sensor's plug wiggled loose.",
    "{team}'s weather station has stopped reporting. Some say it's on strike for better working conditions. Others say the I²C wires (the two signal wires the sensor talks on) came undone. Go and look.",
    "Houston, we have a problem: {team}'s air sensor went silent. On the International Space Station, astronauts check their air sensors every day. Your bin deserves the same.",
    "Missing: one air sensor, last seen measuring the sky above {team}. Answers to 'BME280'. If found, please reconnect to the board.",
    "Rumours swirl at {team}: the air sensor has been kidnapped by a gang of fruit flies. The truth is usually duller: a loose wire, or a sensor that got bumped. It worked before, so it can work again.",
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
    xlo: ["The air is freezing at {v}.", "Air {v}: very cold for a worm bin.", "Bin air a frosty {v}.", "Air temp {v}: move away from the window.", "Chilly air: {v}.", "The air above is {v}, too cold.", "Air {v}: brrr."],
    lo: ["The air is cool at {v}.", "Air on the cool side ({v}).", "Bin air {v}: cool and calm.", "Cool air ({v}).", "Air temp a crisp {v}.", "The air is a cool {v}.", "Air {v}: jacket weather."],
    ok: ["The air is a pleasant {v}.", "Air {v}: just right.", "Bin air a mild {v}.", "Air temp {v}: no complaints.", "The air sits at {v}.", "Air {v}: fair weather.", "Mild air ({v})."],
    hi: ["The air is warm at {v}.", "Air {v}: on the warm side.", "Bin air a toasty {v}.", "Warm air ({v}).", "Air temp up to {v}.", "The air is warm today: {v}.", "Air {v}: balmy."],
    xhi: ["The air is far too hot at {v}!", "Air {v}: shade the bin now.", "Hot air alert: {v}.", "Air temp {v}: too hot.", "The air has hit {v}.", "Air {v}: greenhouse conditions.", "Air {v}: scorching."],
    stopped: ["The air sensor has gone silent.", "No air readings: check the air sensor.", "The air sensor is missing in action.", "Air sensor: radio silence.", "Air sensor stopped answering.", "Where did the air sensor go?", "The air sensor needs a look."],
    glitch: ["The air sensor says {v}: unlikely.", "Air reading {v}? The sensor is confused.", "Air sensor reads nonsense ({v}).", "Impossible air reading ({v}).", "Air sensor needs a re-seat ({v}).", "Air {v}? Not on this planet.", "Air sensor making things up ({v})."]
  };

  /* ---------------------------------------------------------------- humidity */
  S.air_h = {
    head: {
      xlo: ["{team} Air Drier Than a Desert", "Humidity Crash at {team}: {v}", "{team} Worms Feel Thirsty Just Looking Around", "Bone-Dry Air Over {team}", "{team}: Lip Balm Sales Soar", "Desert Winds Blow Through {team}", "{team} Humidity Hits the Floor"],
      lo: ["Dry Air at {team}", "{team} Humidity Dips to {v}", "{team} Air on the Thirsty Side", "{team}: Crisp and Dry", "Dry Spell Above {team}", "{team} the Least Humid in Class", "{team} Air Could Use a Mist"],
      ok: ["Humidity Just Right at {team}", "{team} Air Comfortably Damp", "Tropical but Pleasant at {team}", "{team}: {v} Humidity, Zero Complaints", "{team} Hits Humidity Sweet Spot", "Muggy in a Good Way at {team}", "{team} Air: Worm-Approved"],
      hi: ["Muggy Days at {team}", "{team} Humidity Climbs to {v}", "Rainforest Conditions at {team}", "{team} Air Thick Enough to Swim In", "{team}: Most Humid in Class", "Steamy Times at {team}", "{team} Lid Fogging Up"],
      xhi: ["CLOUD FORMS INSIDE {team}", "{team} Humidity Maxes Out", "It's Raining Inside {team}", "{team} Air Can Hold No More", "Condensation Catastrophe at {team}", "{team} Declared Indoor Rainforest", "Drip Drip Drip at {team}"],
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
        "Humidity crash at {team}: {v}. The worms would like their rainforest back, please."
      ],
      lo: [
        "{team}'s air is on the dry side at {v} humidity. Keep the lid on and check the bedding's damp.",
        "Humidity {v} at {team}[, {diff}]. A worm bin usually sits above 70 %. Lower means it's losing water to the room.",
        "{team} is the least humid bin in class at {v}. A little more damp bedding would help.",
        "Dryish air at {team} ({v}). Air gets drier when it warms up: same water, more room for it.",
        "{team} reports {v} humidity. Not dangerous, just thirsty air.",
        "The air at {team} is {v} humid. Worms don't mind much, but the bedding does.",
        "{team}: {v} humidity. Time to check the lid fits."
      ],
      ok: [
        "The air in {team}'s bin is a comfortable {v} humid. Damp food and damp worms breathe water out, which keeps a closed bin humid.",
        "{team}'s humidity sits at {v}[, between {min} and {max} today]. Worm-perfect.",
        "Humidity {v} at {team}[, {diff}]. Just the kind of damp air worm skin likes.",
        "{team}: {v} humidity. Fun fact: a closed worm bin is a tiny water cycle. Water evaporates from food and bedding, then condenses on the lid.",
        "Comfortably humid at {team} ({v}). The worms' skin stays moist without them having to work at it.",
        "{team} reports {v} humidity: rainforest-ish, in a good way.",
        "Nothing to report from {team}'s humidity ({v}), and nothing to report is good news."
      ],
      hi: [
        "{team}'s air is muggy at {v} humidity. That's normal for a busy bin, but watch for water collecting on the lid.",
        "Humidity {v} at {team}[, {diff}]. Very damp air means the bedding is probably very damp too. Check it.",
        "{team} is the most humid bin in class at {v}. Lots of watery food? Fruit and vegetables are mostly water, and it has to go somewhere.",
        "Steamy at {team}: {v} humidity. When the air can't hold any more water, it condenses. That's how clouds work, and also how bin lids get wet.",
        "{team}: {v} humidity. Leave the lid open a crack for an hour to let some damp air escape.",
        "Rainforest report from {team}: {v}. Real rainforests sit around 80–90 % humidity. You're basically in the Amazon.",
        "The air in {team} is a sticky {v}. The worms like it. The bin's paperwork doesn't."
      ],
      xhi: [
        "{team}'s humidity is {v}: the air is saturated. It can't hold any more water, so it's dripping onto the lid and the bedding. Add dry shredded paper and let the bin breathe.",
        "It's raining inside {team} ({v} humidity)! Water evaporates from the warm bedding, rises and condenses on the cooler lid: a whole water cycle in one bin.",
        "{team} reads {v} humidity[, {diff}]. Bedding this damp loses its air pockets. Fluff it up and add something dry.",
        "Maxed out: {team} at {v}. When humidity hits 100 % the air is at its 'dew point', and water starts appearing as droplets. That's what fog is!",
        "{team} has an indoor cloud ({v} humidity). Prop the lid open a little and add dry cardboard.",
        "Condensation warning at {team}: {v}. Too much water in the air usually means too much water in the bedding below.",
        "{team}'s air is as wet as air can be ({v}). The worms are fine, but the bedding might not be. Check for puddles."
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
    xlo: ["Humidity very low at {v}.", "Air bone-dry ({v} humidity).", "Humidity {v}: close the lid.", "Desert-dry air: {v}.", "Humidity {v}: the bin is drying out.", "Very dry air ({v}).", "Humidity crashed to {v}."],
    lo: ["Humidity on the low side ({v}).", "Dryish air: {v} humidity.", "Humidity {v}: keep the lid on.", "Air a bit dry ({v}).", "Humidity dipping ({v}).", "Humidity {v}: thirsty air.", "Slightly dry air ({v})."],
    ok: ["Humidity a comfy {v}.", "Air nicely humid ({v}).", "Humidity {v}: worm-perfect.", "Damp air, just right ({v}).", "Humidity {v}: no complaints.", "Pleasantly humid ({v}).", "Humidity steady at {v}."],
    hi: ["Humidity high at {v}.", "Muggy air ({v}).", "Humidity {v}: watch the lid.", "Steamy air: {v}.", "Humidity climbing ({v}).", "Air very damp ({v}).", "Humidity {v}: rainforest mode."],
    xhi: ["Humidity maxed out at {v}!", "It's raining in the bin ({v}).", "Humidity {v}: condensation alert.", "Air saturated ({v}).", "Humidity {v}: add dry bedding.", "Cloud forming in the bin ({v}).", "Humidity {v}: dripping lid."],
    stopped: ["The humidity sensor went quiet.", "No humidity reading.", "Humidity: sensor missing.", "Humidity unknown today.", "The humidity sensor needs a look.", "Humidity sensor stopped.", "Humidity: radio silence."],
    glitch: ["Humidity reads {v}: impossible.", "Humidity sensor confused ({v}).", "Humidity {v}? Not possible.", "Odd humidity reading ({v}).", "Humidity sensor hiccup ({v}).", "Humidity {v}: check the sensor.", "Humidity reading off the charts ({v})."]
  };

  /* ---------------------------------------------------------------- pressure (weather) */
  S.air_p = {
    head: {
      xlo: ["STORM WARNING Over {team}", "Pressure Plunges at {team}: {v}", "{team} Barometer Says Batten Down the Hatches", "Low-Pressure System Swallows {team}", "{team} Weather Desk: Grab an Umbrella", "Something Big Is Brewing Over {team}", "{team} Pressure Takes a Dive"],
      lo: ["Clouds Gathering Over {team}", "{team} Pressure Dips to {v}", "Unsettled Skies Above {team}", "{team} Barometer Points to Rain", "{team}: Umbrella Weather Ahead?", "Low Pressure Lounging Over {team}", "{team} Feels the Weather Change"],
      ok: ["Steady Skies Over {team}", "{team} Barometer: All Calm", "{team} Pressure Normal at {v}", "Nothing Brewing Over {team}", "{team}: Fair and Settled", "Calm Weather Above {team}", "{team} Air Pressure Keeps Its Cool"],
      hi: ["High Pressure, Clear Skies for {team}", "{team} Barometer Rises to {v}", "Settled Weather Moves Over {team}", "{team}: Sunglasses Weather?", "High-Pressure System Visits {team}", "{team} Pressure on the Up", "Blue Skies Forecast for {team}"],
      xhi: ["Record High Pressure at {team}", "{team} Barometer Goes Sky-High", "Mighty High: {team} at {v}", "{team} Under a Dome of Air", "Rock-Solid Weather Over {team}", "{team} Pressure Off the Scale (Almost)", "{team}: The Air Is Heavy Today"],
      stopped: ["{team} Barometer Goes Missing", "{team} Weather Station Lost", "{team} Can't Feel the Weather", "Pressure Sensor Silent at {team}", "{team} Air Sensor Vanishes"],
      glitch: ["{team} Pressure Reads {v}: Up a Mountain?", "{team} Barometer Reports From Space", "{team} Pressure Defies Gravity", "Experts Question {team} Barometer", "{team} Air Pressure: Not Possible"]
    },
    story: {
      xlo: [
        "The barometer at {team} has dropped to {v}. Falling air pressure often means a storm is on the way. Look outside! Fun fact: after heavy rain, worms come up to the surface. Scientists are still arguing about exactly why.",
        "{team} reads {v}, very low air pressure[, {diff}]. Low pressure means rising air, and rising air makes clouds and rain. Your bin is a weather station.",
        "Storm watch at {team}: {v}. Air pressure is the weight of all the air above you, about the weight of a car pressing on every square metre. Today it's lighter than usual.",
        "{team}'s pressure is down to {v}. Sailors used barometers like this one to see storms coming before radar existed.",
        "Low, low, low: {team} at {v}. Every bin in the room shares the same air, so this is the whole room's weather, not just {team}'s.",
        "{team} reports {v}. Worms don't have barometers, but some scientists think they can sense the vibrations of rain on the ground.",
        "The air over {team} is unusually light today ({v}). Does it feel stormy outside? Compare with tomorrow."
      ],
      lo: [
        "{team}'s barometer reads {v}, a bit lower than usual. Unsettled weather might be on the way.",
        "Pressure {v} at {team}[, {diff}]. Low pressure brings clouds; high pressure brings clear skies.",
        "{team}: {v}. Air pressure changes with the weather and with height: about 12 hPa less for every 100 m you climb.",
        "Low-ish pressure at {team} ({v}). Check the window. Is it cloudy?",
        "{team} reads {v}. Every bin in the room should read about the same. If yours doesn't, the sensor may need calibrating!",
        "The barometer at {team} sits at {v}, on the low side. Science homework: does it rain tomorrow?",
        "{team}: {v} and drifting down. Weather on the move."
      ],
      ok: [
        "{team}'s barometer reads {v}, normal air pressure for around here. Settled weather.",
        "Air pressure at {team}: {v}[, {diff}]. Normal pressure at sea level is about 1013 hPa. How does yours compare?",
        "Calm skies at {team} ({v}). Air presses on everything all the time; we just don't feel it because our bodies push back the same amount.",
        "{team}: {v}. Steady pressure means steady weather.",
        "The barometer at {team} says {v}. Nothing brewing.",
        "{team} reads {v}. Fun fact: the BME280 measures pressure with a tiny membrane that bends as the air pushes on it.",
        "Pressure check at {team}: {v}. All quiet on the weather front."
      ],
      hi: [
        "{team}'s barometer reads {v}, higher than usual. High pressure usually brings clear, dry weather.",
        "Pressure up at {team}: {v}[, {diff}]. Sinking air under high pressure stops clouds forming. Sunny days ahead?",
        "{team}: {v}. High-pressure days are often cold on winter nights: clear skies let heat escape into space.",
        "Clear-sky pressure at {team} ({v}). Look outside and check: blue sky?",
        "{team} reads {v}. The whole room shares this air, so the whole class should see this too.",
        "High pressure over {team}: {v}. Great weather for kites. Less great for worms looking for rain.",
        "{team}'s barometer climbs to {v}. Settled weather moving in."
      ],
      xhi: [
        "{team} reads {v}: very high air pressure. Sinking air under a big high-pressure system makes clear skies and calm weather.",
        "Record territory at {team}: {v}[, {diff}]. All that air pressing down is why high-pressure days feel still.",
        "{team}'s barometer is way up at {v}. Weather forecasters call this a 'blocking high': it can sit for days.",
        "{team}: {v}. If every bin reads this high, it's the weather. If only yours does, it's the sensor.",
        "Big high over {team} ({v}). Expect calm, dry, clear weather. Or a sensor that needs calibrating.",
        "{team} reports {v}. Air molecules are packed tighter today. They're still invisible, though.",
        "The air is heavy at {team}: {v}. That's the most air above us in a while."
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
    xlo: ["Pressure very low at {v}: storm weather?", "Barometer plunging ({v}).", "Pressure {v}: stormy.", "Very low pressure ({v}).", "Pressure {v}: grab an umbrella.", "Barometer at {v}: weather's coming.", "Pressure {v}: unsettled."],
    lo: ["Pressure a little low ({v}).", "Barometer dipping ({v}).", "Pressure {v}: clouds likely.", "Lowish pressure ({v}).", "Pressure {v}: unsettled.", "Barometer at {v}.", "Pressure drifting down ({v})."],
    ok: ["Pressure steady at {v}.", "Barometer normal ({v}).", "Pressure {v}: settled weather.", "Calm pressure ({v}).", "Pressure {v}: all quiet.", "Barometer at {v}, normal.", "Pressure {v}: fair."],
    hi: ["Pressure up at {v}: clear skies?", "Barometer rising ({v}).", "Pressure {v}: fair weather.", "High pressure ({v}).", "Pressure {v}: settled.", "Barometer at {v}, high.", "Pressure climbing ({v})."],
    xhi: ["Pressure very high at {v}.", "Barometer sky-high ({v}).", "Pressure {v}: rock-steady weather.", "Very high pressure ({v}).", "Pressure {v}: calm and clear.", "Barometer at {v}, very high.", "Pressure {v}: heavy air."],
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
