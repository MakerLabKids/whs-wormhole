/* Newsroom copy: MORE COMBINATIONS (see copy-combos.js for how they work). */
(function (N) {
  var HOT = ['hi', 'xhi'], COLD = ['lo', 'xlo'], WET = ['hi', 'xhi'], DRY = ['lo', 'xlo'], OK = ['ok'];
  var SINK = ['hi', 'xhi'], FULL = ['lo', 'xlo'], LOWP = ['lo', 'xlo'], HIGHP = ['hi', 'xhi'];
  var C = N.copy.combos;
  function add(id, when, weight, mood, head, story) { C.push({ id: id, when: when, weight: weight, mood: mood, head: head, story: story }); }

  add('cold-front', { air_p: LOWP, air_t: COLD }, 42, 'stormy',
    ["Cold Front Hits {team}", "{team} Barometer Drops, Temperature Follows", "Winter Storm Watch at {team}", "{team}: Chilly and Unsettled", "{team} Braces for Bad Weather", "Grey Skies, Cold Air at {team}", "{team} Weather Turns Nasty"],
    ["Low pressure ({air_p}) and cool air ({air_t}) at {team}: a cold front may be passing. Cold fronts push warm air up fast, which makes clouds and showers.",
     "{team}: {air_p}, {air_t}. Weather forecasters watch exactly these two numbers. Your bin is doing their job.",
     "Cold and unsettled at {team} ({air_t}, {air_p}). Worms in the wild dig deeper when the weather turns cold.",
     "{team}'s barometer is down ({air_p}) and the air is cool ({air_t}). Look outside: windy? rainy?",
     "{team}: pressure {air_p}, air {air_t}. Check again tomorrow. Does the pressure rise as the weather clears?",
     "A cold front at {team}? Low pressure ({air_p}) plus cool air ({air_t}) says yes.",
     "{team}: {air_t} and {air_p}. Grab a jumper. The worms would if they could."]);

  add('heat-dome', { air_p: HIGHP, air_t: HOT }, 45, 'sunny',
    ["Heat Dome Over {team}", "{team}: High Pressure, High Heat", "Sunny and Sizzling at {team}", "{team} Bakes Under Clear Skies", "{team}: The Sun Is Winning", "Blue Sky Heat at {team}", "{team} Under a Lid of Warm Air"],
    ["High pressure ({air_p}) and warm air ({air_t}) at {team}. Sinking air under a high warms as it's squeezed, and clear skies let the sun in. Keep the bin in the shade.",
     "{team}: {air_p}, {air_t}. Weather scientists call a stuck high-pressure system a 'heat dome'. Your bin has its own small one.",
     "Sizzling at {team} ({air_t}) under high pressure ({air_p}). Sunny days through a window can heat a bin fast.",
     "{team}'s air is warm ({air_t}) and the barometer high ({air_p}). Perfect beach weather. Terrible worm weather.",
     "{team}: clear skies and warm air ({air_p}, {air_t}). Check the bedding temperature too.",
     "Heat under a high at {team}: {air_t}, {air_p}.",
     "{team}: {air_p} and {air_t}. Sunscreen for the bin? (A shady spot works better.)"]);

  add('compacted', { surface: SINK, moist: WET }, 48, 'soggy',
    ["{team} Bedding Sinks Into Mud", "{team}: Soggy and Squashed", "The Great Compaction at {team}", "{team} Bedding Packed Down Flat", "{team}: Heavy, Wet, and Sinking", "Mudslide at {team}", "{team}'s Bedding Needs a Fluff"],
    ["{team}'s surface has dropped ({surface}) and the bedding is wet ({moist}). Wet bedding packs down and squeezes the air out: worms need those air spaces. Fluff it up with a fork and add dry paper.",
     "Compaction at {team}: {surface} to the surface, {moist} moisture. Soil scientists measure exactly this: squashed soil drains badly and has no air.",
     "{team}: wet and sunken ({moist}, {surface}). Is it eaten, or just squashed? Feel how heavy the bedding is.",
     "The bedding at {team} is sinking under its own wet weight ({surface}, {moist}).",
     "{team}: low surface ({surface}), high moisture ({moist}). Mix in something dry and fluffy.",
     "Mudslide report from {team} ({surface}, {moist}).",
     "{team}'s bedding: wet ({moist}) and flat ({surface}). Give it air."]);

  add('cold-and-full', { soil_t: COLD, surface: FULL }, 46, 'cool',
    ["Food Piling Up at Chilly {team}", "{team}: Too Cold to Eat", "Dinner Goes Cold at {team}", "{team} Worms Leave Their Plates Full", "Slow Eaters at {team}", "{team}: Full Bin, Slow Worms", "Leftovers Everywhere at {team}"],
    ["{team}'s bedding is cool ({soil_t}) and the bin is full ({surface}). Cold worms eat slowly, so the food is piling up. Hold off feeding until it warms up.",
     "{team}: {soil_t} and a full bin ({surface}). Uneaten food in a cool bin can go mouldy before the worms get to it.",
     "Slow eaters at {team} ({soil_t}). Worm metabolism drops when it's cold. Fewer feeds until it warms.",
     "{team}'s food pile is high ({surface}) and the worms are chilly ({soil_t}). A warmer spot would get them eating again.",
     "Leftovers at {team}: {surface} to the surface, {soil_t} in the bedding.",
     "{team}: cold worms ({soil_t}), full plates ({surface}). Patience, or a warmer room.",
     "{team}: too cold to finish dinner ({soil_t})."]);

  add('warm-and-hungry', { soil_t: HOT, surface: SINK }, 46, 'hungry',
    ["Warm Worms, Empty Plates at {team}", "{team} Worms Eating Like Crazy", "{team}: Hot Appetites", "Feeding Frenzy at {team}", "{team} Worms Speed-Eat", "{team}: Warm and Ravenous", "Busy, Busy Worms at {team}"],
    ["{team}'s bedding is warm ({soil_t}) and the surface is sinking ({surface}). Warm worms eat fast (their metabolism speeds up), so they've emptied their plates. Feed them, but keep an eye on the heat.",
     "Feeding frenzy at {team}: {soil_t}, {surface} to the surface. Worms in warm bedding can eat a lot more each day.",
     "{team}: warm and hungry ({soil_t}, {surface}). Time to feed.",
     "{team}'s worms are speed-eating ({surface}) in the warmth ({soil_t}).",
     "Hot appetites at {team}: {soil_t}. Food vanishing ({surface}).",
     "{team}: the warmth ({soil_t}) has the worms eating fast ({surface}).",
     "{team}: busy worms, empty bin. Feed them."]);

  add('humid-but-cool', { air_h: WET, soil_t: COLD }, 40, 'soggy',
    ["Damp Chill at {team}", "{team}: Muggy Air, Cool Soil", "{team} Feels Clammy", "{team}: Wet Air, Cold Feet", "{team} Steams in the Cold", "Clammy Conditions at {team}", "{team}: Damp and Dreary"],
    ["{team}'s air is damp ({air_h}) and the bedding cool ({soil_t}). Clammy. Watch for mould: it loves damp and still air.",
     "{team}: {air_h} humidity over cool bedding ({soil_t}). Water condenses on cool surfaces, so expect a wet lid.",
     "Clammy at {team} ({air_h}, {soil_t}). A drier, warmer spot would cheer things up.",
     "{team}: damp air, cool soil ({air_h}, {soil_t}).",
     "{team} feels like a cave: humid ({air_h}) and cool ({soil_t}). Worms don't mind caves.",
     "Damp and dreary at {team} ({air_h}, {soil_t}).",
     "{team}: {air_h} humidity, {soil_t} bedding."]);

  add('air-gone-soil-ok', { air_t: ['stopped'], soil_t: OK, moist: OK }, 82, 'missing',
    ["{team}: The Worms Are Fine, the Sky Is Gone", "{team} Air Sensor Vanishes; Worms Unbothered", "{team}: Down Below, All Is Well", "Mystery of {team}'s Missing Sky", "{team}'s Air Sensor Abducted, Probes Report Normal", "{team}: Half a Weather Station", "{team} Underground Calm, Overhead Silent"],
    ["Good news and odd news from {team}: the bedding is fine ({soil_t}, {moist}), but the air sensor above has vanished. Witnesses report a bright light and a humming noise. Scientists suspect a loose wire, but haven't ruled out aliens. Check the air sensor's four wires.",
     "{team}'s worms are comfortable ({soil_t}, {moist}). Its air sensor is missing. Was it in space? In space there is no air to measure at all, so it would have nothing to report. More likely: unplugged.",
     "Below ground at {team}: all normal. Above: silence. The air sensor stopped answering. It talks on the same two wires as the laser, so check both.",
     "{team} is half a weather station today: soil fine ({soil_t}, {moist}), air sensor gone. Detectives wanted.",
     "{team}'s probes say everything's fine. Its air sensor says nothing at all. Investigate!",
     "The worms at {team} are fine ({soil_t}). The sky above them has gone quiet. Follow the air sensor's wire.",
     "{team}: underground calm ({soil_t}, {moist}), overhead silence. Reconnect the air sensor."]);

  add('laser-gone-feeding-day', { surface: ['stopped'], moist: OK }, 78, 'missing',
    ["{team} Laser Lost: How Hungry Are the Worms?", "{team} Can't Count Its Dinner", "{team}: Blind Lid, Happy Bedding", "Feeding Day Mystery at {team}", "{team} Laser Goes Dark", "{team}: Nobody Knows How Full It Is", "{team} Asks: Is It Feeding Day?"],
    ["The laser on {team}'s lid has stopped, so nobody knows how full the bin is. The bedding is fine ({moist}). Use a ruler today, then check the laser's wire.",
     "{team} can't see its own dinner: the laser stopped. Moisture's fine ({moist}). Open the lid and look!",
     "{team}'s lid laser has gone dark. Without it, the paper can't tell you if your worms are hungry. Lift the lid and judge for yourself.",
     "Feeding day mystery at {team}: the surface laser stopped. Bedding moisture is fine ({moist}).",
     "{team}: laser silent, bedding damp and happy ({moist}). Fix the laser and measure again.",
     "{team} doesn't know how full it is. The laser stopped. Is it still pointing down?",
     "Nobody knows how full {team} is today. The laser's out."]);

  add('two-glitches', { moist: ['glitch'], soil_t: ['glitch'] }, 80, 'confused',
    ["{team}'s Probes Both Talking Nonsense", "Double Glitch at {team}", "{team}: Two Probes, Zero Sense", "{team} Probes Report From Opposite Ends of the Universe", "Science Desk Gives Up on {team}", "{team}: Everything Is Impossible", "{team} Probes in a Muddle"],
    ["Both of {team}'s probes are reading impossible numbers: moisture {moist}, temperature {soil_t}. When two sensors go strange together, look at what they share: the board, its power, or a cable that's been pulled.",
     "Double glitch at {team} ({moist}, {soil_t}). If the bin were really like that, the worms would have opinions. They don't. Check the probes' plugs.",
     "{team}'s probes are both reporting fiction ({moist} and {soil_t}). Has the board been moved or bumped?",
     "Our science desk has given up on {team}'s readings ({moist}, {soil_t}). Time for a hands-on inspection.",
     "{team}: two impossible readings. One loose connection could cause both.",
     "{team}'s probes are in a muddle ({moist}, {soil_t}). Check them.",
     "Everything is impossible at {team} today. Check the probes."]);

  add('too-good-to-be-true', { soil_t: OK, moist: OK, surface: OK, air_t: OK }, 18, 'win',
    ["{team}: The Perfect Bin?", "Everything Just Right at {team}", "{team} Wins the Day", "{team}: Nothing Wrong. At All.", "Model Bin: {team}", "{team} Sets the Standard", "{team}: Textbook Worm Farming"],
    ["{team} is perfect today: bedding {soil_t} at {moist} moisture, comfortable air ({air_t}), a steady surface ({surface}). The kind of bin worm farmers frame and put on the wall.",
     "Every reading at {team} is in the comfortable range. Textbook stuff. Keep notes on what you're doing, so you can do it again.",
     "{team}: soil {soil_t}, moisture {moist}, air {air_t}, surface {surface}. All just right. Suspiciously right. Go and check anyway!",
     "Model bin: {team}. Temperature, moisture, air and food all in balance.",
     "{team} sets the standard today ({soil_t}, {moist}, {air_t}).",
     "Nothing wrong at {team}. At all. Celebrate, then check the worms are eating.",
     "{team}: textbook worm farming. Five hearts, all happy."]);

  add('dry-and-humid-air-hot', { air_t: HOT, moist: DRY }, 50, 'parched',
    ["{team}: Warm Air Drying the Bedding", "{team} Bedding Losing Water to the Heat", "{team}: Heat Wins, Moisture Loses", "Evaporation Station: {team}", "{team} Dries Out in the Warmth", "{team}: Thirsty Bedding Under Warm Air", "{team}: Where Did the Water Go?"],
    ["The air over {team} is warm ({air_t}) and the bedding dry ({moist}). Warm air carries water away (evaporation), and the warmer it is, the faster it goes. Mist the bedding and keep the lid on.",
     "Evaporation station at {team}: {air_t} air, {moist} bedding. Water goes from the bedding into the warm air.",
     "{team}: warm air ({air_t}), dry bedding ({moist}). Puddles dry faster on hot days for the same reason.",
     "{team}'s bedding is losing its water to the warm air ({air_t}, {moist}).",
     "Heat wins, moisture loses at {team} ({air_t}, {moist}). Spray bottle!",
     "{team}: thirsty bedding ({moist}) under warm air ({air_t}).",
     "{team}: {air_t} air is drying out the bedding ({moist})."]);

  add('just-fed-cool', { surface: FULL, soil_t: OK, moist: OK }, 30, 'full',
    ["Dinner Served at {team}", "{team}: Freshly Fed", "{team} Restocks the Pantry", "Full Plates at {team}", "{team}: The Buffet Is Open", "{team} Worms Have a Feast Ahead", "{team}: Fed and Comfy"],
    ["{team} looks freshly fed: the surface is high ({surface}) and the bedding comfortable ({soil_t}, {moist}). Watch the surface sink over the next few days.",
     "The buffet is open at {team} ({surface} to the surface). Comfy bedding, plenty of food.",
     "{team}: full plates ({surface}), happy bedding ({soil_t}, {moist}). Perfect.",
     "{team} has restocked: {surface} to the surface.",
     "{team}'s worms have a feast ahead ({surface}).",
     "Fed and comfy at {team} ({surface}, {soil_t}).",
     "{team}: dinner served. Now measure how fast it goes."]);

  add('pressure-and-surface', { air_p: LOWP, surface: SINK }, 30, 'stormy',
    ["{team}: Stormy Skies, Hungry Worms", "{team} Feeds Through the Storm", "Low Pressure, Low Bedding at {team}", "{team}: Weather Down, Dinner Down", "{team} Worms Eat Through Bad Weather", "{team}: Unsettled Skies, Empty Plates", "{team}: The Storm Can't Stop Them"],
    ["Low pressure outside ({air_p}) and a sinking surface ({surface}) at {team}. The worms don't care about the weather: they're eating. Time to feed.",
     "{team}: {air_p}, {surface} to the surface. Storm or not, worms eat.",
     "{team}'s worms are eating through the bad weather ({surface}).",
     "Low pressure ({air_p}), low bedding ({surface}) at {team}.",
     "{team}: the weather's dropping and so is the food ({air_p}, {surface}).",
     "{team}: unsettled skies, empty plates.",
     "{team}: the storm can't stop these worms ({surface})."]);
})((typeof window !== "undefined" ? window : globalThis).News);
