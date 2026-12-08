/* Newsroom copy: COMBINATIONS. When two or more sensors tell a story together, that story wins.
   when: {metric: [states]}; weight: how newsworthy (single sensors: extreme 65, high/low 30), so a
   combo with an extreme in it says 66+ and beats a lone extreme; mood picks the picture.
   Tokens as in the sensor files, plus each metric's own reading by name: {soil_t} {moist} {air_t}
   {air_h} {air_p} {surface}. */
(function (N) {
  var HOT = ['hi', 'xhi'], COLD = ['lo', 'xlo'], WET = ['hi', 'xhi'], DRY = ['lo', 'xlo'], OK = ['ok'], XHOT = ['xhi'], XCOLD = ['xlo'];
  var SINK = ['hi', 'xhi'], FULL = ['lo', 'xlo'];      // surface: a big distance is a sunken surface
  var C = N.copy.combos;
  function add(id, when, weight, mood, head, story) { C.push({ id: id, when: when, weight: weight, mood: mood, head: head, story: story }); }

  add('wet-below-dry-above', { moist: WET, air_h: DRY }, 55, 'curious',
    ["{team}: Swamp Below, Desert Above", "The Two Climates of {team}", "{team} Bedding Soaked, Air Parched", "Mystery of the Dry Sky Over Wet {team}", "{team} Can't Decide What Weather It Is", "{team}: Two Weathers, One Bin", "{team}: Wet Feet, Dry Head"],
    ["{team}'s bedding is wet ({moist}) but the air above it is dry ({air_h}). That usually means the lid is off: the damp air escapes into the room, while the water stays in the bedding. Put the lid back and the air will catch up.",
     "Two climates in one bin at {team}: soggy bedding ({moist}) and dry air ({air_h}). Water evaporates from the bedding all day, so if the air stays dry, something is letting it escape. Check the lid!",
     "{team} has a swamp under a desert. Bedding at {moist}, air at {air_h}. Investigators suspect an open lid, or a very fresh pour of water that hasn't had time to evaporate.",
     "At {team}, the moisture probe says 'wet!' ({moist}) and the air sensor says 'dry!' ({air_h}). Both can be right: water moves from the wet bedding to the dry air, but slowly. Is the air sensor near an open gap?",
     "{team}'s worms have damp toes and a dry sky. Bedding {moist}, air {air_h}. Science says the air should get more humid soon, unless the lid is open.",
     "The weather at {team} is confused: {moist} moisture below, {air_h} humidity above. A closed bin evens these out. An open one never does.",
     "Wet below, dry above at {team} ({moist} / {air_h}). Fun experiment: close the lid and see how long the air takes to catch up."]);

  add('dry-below-damp-above', { moist: DRY, air_h: WET }, 55, 'curious',
    ["{team}: Damp Air, Dry Dirt", "Puzzle at {team}: Where's the Water Going?", "{team} Sky Wetter Than Its Soil", "{team} Bedding Thirsty Under a Steamy Sky", "The Upside-Down Weather of {team}", "{team} Raises Questions About Its Moisture Probe", "Humid Air, Dusty Bedding at {team}"],
    ["Strange one at {team}: the air is very humid ({air_h}) but the bedding reads dry ({moist}). Either wet food on top is steaming away, or the moisture probe is sitting in a dry pocket. Feel the bedding near the probe.",
     "{team}'s air is damp ({air_h}) while its bedding is dry ({moist}). Water usually moves from wet to dry, so this is backwards. Is the probe buried properly?",
     "Detectives at {team} report humid air ({air_h}) and thirsty bedding ({moist}). Lead suspect: a pile of juicy food on top, with dry bedding underneath where the probe lives.",
     "{team}: {air_h} humidity above, {moist} moisture below. The lid might be dripping condensation in one spot while the rest dries out. Mix the bedding.",
     "Upside-down weather at {team}: damp air ({air_h}), dry soil ({moist}). Worth an investigation with your fingers.",
     "{team}'s air sensor and moisture probe disagree ({air_h} vs {moist}). One way to find out who's right: squeeze a handful of bedding.",
     "{team} has a steamy sky over dusty ground ({air_h} / {moist}). The worms are probably hiding where it's damp."]);

  add('hot-and-wet', { soil_t: HOT, moist: WET }, 58, 'steamy',
    ["Steam Room Opens at {team}", "{team}: Hot and Soggy", "Compost Kitchen Bubbling at {team}", "{team} Turns Into a Rainforest Floor", "Sticky Times at {team}", "{team} Warm, Wet, and Wonderfully Smelly?", "Jungle Conditions in {team}"],
    ["{team}'s bedding is warm ({soil_t}) and wet ({moist}): perfect for bacteria, which break food down fastest when it's warm and damp. The trouble is that wet bedding runs out of air, and then the smelly bacteria take over. Add dry paper and fluff it up.",
     "Steam room at {team}: {soil_t} and {moist} moisture. Busy bacteria make heat, and heat speeds up the bacteria. Break the cycle with dry bedding and a good mix.",
     "{team} is warm and soggy ({soil_t}, {moist}). Fruit flies love these conditions. So do mould and fungus. Worms like it a bit drier.",
     "Jungle report from {team}: {soil_t} and {moist}. In a real rainforest, fallen leaves rot in weeks for the same reason. Your bin is composting at top speed.",
     "{team}: hot ({soil_t}) and wet ({moist}). Sniff test! A sour smell means there's not enough air in the bedding.",
     "The bedding at {team} is steaming along at {soil_t} with {moist} moisture. Great for composting, risky for worms. Keep it fluffy.",
     "Warm + wet = fast rot. {team} ({soil_t}, {moist}) is a compost speed champion today. Make sure the worms can still breathe."]);

  add('hot-and-dry', { soil_t: HOT, moist: DRY }, 58, 'hot',
    ["{team} Bakes in the Sun", "Desert Heat at {team}", "{team}: Hot, Dry and Grumpy", "Sahara Conditions Reported in {team}", "{team} Worms Seek Shade and Water", "Dry Heat Grips {team}", "{team} Is a Toaster"],
    ["{team}'s bedding is hot ({soil_t}) and dry ({moist}): the worst pair for worms. Heat dries the bedding, and dry skin can't breathe. Water first, then find the heat source.",
     "Desert alert at {team}: {soil_t}, {moist} moisture. Warm air pulls water out of bedding fast. Is the bin in the sun?",
     "{team} is baking ({soil_t}) and parched ({moist}). Worms will burrow as deep as they can to find cool, damp bedding. Help them out with a spray bottle.",
     "{team}: hot and dry ({soil_t} / {moist}). Real worms in a drought go into a dormant ball called 'aestivation', a summer sleep. Let's not make them.",
     "The Sahara has nothing on {team} today: {soil_t} and {moist}. Move it, water it, check it again tomorrow.",
     "{team} is hot and dry ({soil_t}, {moist}). Each problem makes the other worse: heat dries the bedding, and dry bedding heats up faster. Fix both.",
     "Toaster conditions at {team} ({soil_t}, {moist}). Mist, shade, and a lid."]);

  add('cold-and-wet', { soil_t: COLD, moist: WET }, 55, 'soggy',
    ["Cold Swamp at {team}", "{team}: Chilly and Soggy", "Bog Season Arrives at {team}", "{team} Worms Wear Wellies", "Mud Pie Contest Cancelled at {team} Due to Cold", "{team}: Cold Feet, Wet Feet", "A Damp Chill Over {team}"],
    ["{team}'s bedding is cool ({soil_t}) and wet ({moist}). Cold slows the worms down, so they eat less, and uneaten food in wet bedding goes mouldy. Fewer feeds, more dry paper.",
     "Bog conditions at {team}: {soil_t}, {moist}. Cold, wet bedding is where mould is happiest. Check for fuzzy patches.",
     "{team} is a cold swamp ({soil_t}, {moist}). Cold water holds more oxygen than warm water. Small comfort for a worm in a puddle.",
     "{team}: chilly and soggy ({soil_t} / {moist}). Move the bin somewhere warmer and add dry bedding; the worms will thank you.",
     "Damp chill at {team} ({soil_t}, {moist}). The worms have slowed down. Hold the food until they catch up.",
     "{team}'s bedding: {soil_t} and {moist}. Slow worms + wet food = a smelly bin. Go easy on feeding.",
     "Wellies weather at {team}: {soil_t}, {moist}."]);

  add('cold-and-dry', { soil_t: COLD, moist: DRY }, 55, 'cold',
    ["Frozen Tundra at {team}", "{team}: Cold and Crackly", "Polar Desert Found in {team}", "{team} Worms Huddle for Warmth", "Antarctic Conditions at {team}", "{team}: Brrr and Dry", "Winter Comes to {team}"],
    ["{team}'s bedding is cold ({soil_t}) and dry ({moist}): tundra conditions. Worms slow right down in the cold and dry out in dry bedding. A warmer spot and a spray bottle are the fix.",
     "Polar desert at {team}: {soil_t} and {moist}. Antarctica is the driest continent on Earth. {team} is doing its best impression.",
     "{team}: cold ({soil_t}), dry ({moist}). Heaters in winter make rooms warm but dry. Is the bin by a cold window AND a dry vent?",
     "{team}'s worms are huddled together at {soil_t} in {moist} moisture bedding. Huddling saves warmth and moisture. Clever worms.",
     "Frozen tundra report from {team}: {soil_t}, {moist}. Water it and move it somewhere warmer.",
     "{team}: brrr ({soil_t}) and dusty ({moist}). Damp bedding holds heat better than dry bedding. Water helps on both counts.",
     "Winter has come to {team} ({soil_t}, {moist})."]);

  add('soil-warmer-than-air', { soil_t: HOT, air_t: COLD }, 52, 'warm',
    ["{team} Makes Its Own Heat", "Mystery Heat Under {team}", "{team}: Warm Below, Cool Above", "The Compost Furnace of {team}", "{team} Bedding Warmer Than the Room", "{team} Worms Generate Power?", "Underground Heat Wave at {team}"],
    ["{team}'s bedding ({soil_t}) is warmer than the air above it ({air_t}). Where's the heat coming from? Bacteria! When they break food down they release energy as heat. Big compost heaps can reach 60 °C this way.",
     "Science in action at {team}: soil {soil_t}, air {air_t}. The bin is heating itself. That's a sign of lots of food being broken down.",
     "{team} has its own furnace: the bedding sits at {soil_t} while the air is {air_t}. Farmers use the heat from compost to warm greenhouses!",
     "Warm below, cool above at {team} ({soil_t} / {air_t}). Heat rises, so the top of the bedding is losing warmth to the air all the time, and still the bedding stays warmer.",
     "{team}'s compost is cooking: bedding {soil_t}, air {air_t}. Check there isn't a big pile of fresh food heating up in one spot.",
     "{team}: the soil probe ({soil_t}) and air sensor ({air_t}) disagree, and both are right. Microbes are busy down there.",
     "Underground heat at {team}: {soil_t} below, {air_t} above. If it gets much warmer, spread the food out."]);

  add('air-warmer-than-soil', { soil_t: COLD, air_t: HOT }, 50, 'curious',
    ["{team}: Warm Air, Cool Feet", "{team} Bedding Hasn't Caught Up Yet", "Heat Arriving From Above at {team}", "{team}'s Sky Is Warmer Than Its Soil", "Lag Time at {team}", "{team} Air Warms, Soil Waits", "{team} Upside-Down Temperatures"],
    ["{team}'s air is warm ({air_t}) but the bedding is still cool ({soil_t}). Soil changes temperature slowly. It takes hours to warm up and hours to cool down. Check again this afternoon.",
     "{team}: air {air_t}, soil {soil_t}. Damp soil holds a lot of heat, so it's slow to change. Scientists call it 'thermal mass'.",
     "The sun (or a heater) is warming {team} from the top: air {air_t}, bedding {soil_t}. The worms will feel it later.",
     "Lag time at {team}: the air has warmed to {air_t} while the bedding stays at {soil_t}. The same thing happens at the beach: sand heats up fast, deep water slowly.",
     "{team}'s soil ({soil_t}) is cooler than its air ({air_t}). The worms are in the coolest part of the bin, and they planned it that way.",
     "{team}: warm sky ({air_t}), cool ground ({soil_t}). Has the bin just been moved?",
     "Temperatures are upside down at {team}: {air_t} above, {soil_t} below."]);

  add('greenhouse', { air_t: HOT, air_h: WET }, 52, 'steamy',
    ["{team} Becomes a Greenhouse", "Tropical Times at {team}", "{team}: Hot and Humid", "Muggy Heat Hangs Over {team}", "{team} Feels Like a Summer Storm", "Rainforest Canopy Discovered at {team}", "{team} Steams Up"],
    ["The air in {team} is hot ({air_t}) and humid ({air_h}): greenhouse weather. Warm air can hold lots of water, and it's holding plenty. Expect condensation on the lid when it cools.",
     "{team}: {air_t} and {air_h} humidity. Tropical rainforests feel like this. The worms are fine; the bin's lid may drip.",
     "Muggy at {team} ({air_t}, {air_h}). Hot, humid air feels hotter to us because sweat can't evaporate. Worms don't sweat, but they don't love it either.",
     "{team} has turned into a greenhouse ({air_t}, {air_h}). Is the bin in direct sunlight?",
     "Tropical report from {team}: {air_t} and {air_h}. A little air flow would help. Prop the lid open a crack.",
     "{team}'s air is steamy ({air_t}, {air_h}). When this air cools tonight, it will drop its water as dew.",
     "Summer-storm air at {team}: {air_t}, {air_h} humidity."]);

  add('desert-air', { air_t: HOT, air_h: DRY }, 52, 'hot',
    ["Desert Winds Over {team}", "{team}: Hot, Dry Air", "{team} Air Drier Than a Biscuit", "Heat and Dust at {team}", "{team} Forecast: Sunny, Parched", "{team} Feels the Desert Breeze", "{team} Air Could Crack"],
    ["{team}'s air is hot ({air_t}) and dry ({air_h}): the kind of air that sucks the moisture out of everything. Check the bedding, and keep the lid on.",
     "{team}: {air_t}, {air_h} humidity. Heaters warm air without adding water, so the humidity drops. Is the bin near one?",
     "Desert air at {team} ({air_t}, {air_h}). Hot, dry air dries bedding from the top down. Mist the top layer.",
     "{team}'s air is like a desert breeze ({air_t}, {air_h}). The worms will be deeper today, where it's damp.",
     "Heat and dust at {team}: {air_t} and {air_h}. A lid makes a huge difference.",
     "{team}: hot dry air ({air_t}, {air_h}). Desert animals survive by hiding underground in the day. Your worms are doing the same.",
     "Parched air over {team} ({air_t}, {air_h})."]);

  add('cold-fog', { air_t: COLD, air_h: WET }, 50, 'soggy',
    ["Fog Rolls Into {team}", "{team}: Cold and Clammy", "Misty Mornings at {team}", "{team} Lid Weeping With Condensation", "Damp Chill Hangs Over {team}", "{team} Air Thick as Pea Soup", "{team} Gets Foggy"],
    ["{team}'s air is cool ({air_t}) and very humid ({air_h}). Cool air can't hold much water, so it drops it as condensation on the lid. Fog is the same thing, outdoors.",
     "Fog report from {team}: {air_t}, {air_h} humidity. Cold air plus lots of water vapour gives you tiny droplets: a cloud in a box.",
     "{team} is cold and clammy ({air_t}, {air_h}). Wipe the lid and add a layer of dry paper on top of the bedding.",
     "{team}: {air_t} air at {air_h} humidity. Water droplets on the lid will drip back onto the bedding: the bin is raining on itself.",
     "Misty at {team} ({air_t}, {air_h}). Dew forms the same way on grass on cold mornings.",
     "{team}'s air: cool and damp ({air_t}, {air_h}). Keep an eye out for mould.",
     "{team} has its own fog bank ({air_t}, {air_h})."]);

  add('feast', { surface: SINK, moist: OK, soil_t: OK }, 45, 'happy',
    ["Feast Day at {team}", "{team} Worms Clean Their Plates", "{team}: The Hungry, Happy Worms", "Food Disappearing Fast at {team}", "{team} Worms Eat Their Way to Glory", "Big Appetites at {team}", "{team} Breaks Eating Records?"],
    ["Great news from {team}: the surface is sinking ({surface} below the lid) while the temperature ({soil_t}) and moisture ({moist}) are just right. That's the sign of happy, hungry worms. Time to feed them again!",
     "{team}'s worms are eating well. Perfect conditions ({soil_t}, {moist}) and a sinking surface ({surface}). A healthy worm can eat about half its own weight a day.",
     "Feast day at {team}! The surface has dropped to {surface}, and the bedding is comfortable ({soil_t}, {moist}). Keep doing whatever you're doing.",
     "{team}: comfy bedding ({soil_t}, {moist}) and vanishing food ({surface} to the surface). This is what a worm farmer dreams of.",
     "Happy worms at {team}. The bedding is perfect and the surface is going down ({surface}). Measure it every day and graph it!",
     "{team}'s worms are on a roll: {surface} below the lid and dropping, with ideal conditions. Feed them a variety: they like fruit and veg scraps, not citrus or onion.",
     "Clean plates at {team} ({surface} to the surface). The bedding's right, the worms are hungry. Bring dinner."]);

  add('starving-thirsty', { surface: SINK, moist: DRY }, 60, 'parched',
    ["{team} Worms Hungry AND Thirsty", "{team}: Empty Plates, Empty Glasses", "{team} Needs Food and Water, Stat", "Double Trouble at {team}", "{team} Bin Running on Empty", "{team} Worms Send an SOS", "Care Package Needed at {team}"],
    ["{team}'s bin is running low on food ({surface} to the surface) and the bedding is dry ({moist}). Hungry, thirsty worms slow down. Add damp bedding and some juicy food scraps: that fixes both!",
     "Double trouble at {team}: low surface ({surface}) and dry bedding ({moist}). Watery foods like melon rind or lettuce bring water AND dinner.",
     "{team}: empty plates ({surface}) and dry bedding ({moist}). Worms get most of their water from their surroundings. Time for a refill.",
     "SOS from {team}: hungry ({surface}) and thirsty ({moist}). A good feed and a spray will have them wriggling again.",
     "{team}'s bin is on empty: {surface} to the surface, {moist} moisture. Feed and water today.",
     "{team} needs a care package: food (the surface is at {surface}) and water (moisture {moist}).",
     "Running on empty at {team} ({surface}, {moist})."]);

  add('fresh-watery-feed', { surface: FULL, moist: WET }, 45, 'damp',
    ["Big Juicy Dinner at {team}", "{team} Gets a Fresh Delivery", "{team}: Well Fed and Well Watered", "Soggy Feast at {team}", "{team} Worms Swim to Dinner", "Dinner Is Served at {team}", "{team} Bin Brimming"],
    ["{team}'s bin is full ({surface} to the surface) and wet ({moist}). Probably a fresh feed of watery scraps! Fruit and veg are mostly water, so feeding adds moisture too. Add some dry bedding to balance it.",
     "{team}: just fed? The surface is high ({surface}) and the bedding wet ({moist}). Watch the moisture over the next few days.",
     "Full and soggy at {team} ({surface}, {moist}). Cucumbers are about 95 % water. Whatever you fed, it was juicy.",
     "{team}'s worms have a lot to get through ({surface} to the surface, {moist} moisture). Hold off feeding until the surface sinks.",
     "Dinner is served at {team}: a full bin ({surface}) and damp bedding ({moist}). Mix in some dry paper to keep it airy.",
     "{team}: brimming and wet. Fresh food piled up makes a damp, warm pocket. Spread it around.",
     "Big juicy dinner at {team} ({surface}, {moist})."]);

  add('hot-pile', { soil_t: HOT, surface: FULL }, 55, 'hot',
    ["{team} Food Pile Heating Up", "{team}: Fresh Food, Rising Heat", "Hot Compost Alert at {team}", "{team} Bin Full and Warm", "{team}'s Dinner Is Cooking Itself", "Too Much of a Good Thing at {team}?", "{team} Compost Gets Toasty"],
    ["{team}'s bin is full ({surface} to the surface) and warming up ({soil_t}). A big pile of fresh food heats up as bacteria get to work. That's how 'hot composting' works, but worms prefer it cool. Spread the food out.",
     "{team}: full bin, warm bedding ({surface}, {soil_t}). Too much food at once can heat a bin up. Feed little and often.",
     "Hot compost at {team} ({soil_t}). Gardeners build big compost heaps on purpose to get them hot enough to kill weed seeds. Worm bins should stay cooler.",
     "{team}'s dinner is cooking itself: {soil_t} with a full bin ({surface}).",
     "{team}: warm ({soil_t}) and full ({surface}). Watch the temperature tomorrow. If it keeps rising, remove some food.",
     "The fresh food at {team} is warming the bedding to {soil_t}. Worms will avoid the hot spot until it cools.",
     "{team}: too much of a good thing? Full bin ({surface}), warm bedding ({soil_t})."]);

  add('perfect-day', { soil_t: OK, moist: OK }, 12, 'happy',
    ["A Perfect Day at {team}", "{team}: Nothing to Report, Everything to Celebrate", "{team} Worms Living Their Best Life", "Five Hearts Happy at {team}", "{team} Gets It Just Right", "{team}: Worm Paradise", "Another Good Day at {team}"],
    ["Everything's just right at {team}: comfy bedding ({soil_t}) and perfect moisture ({moist}). Fun fact: a worm has five pairs of 'hearts' (aortic arches) pumping its blood, and today they're all happy.",
     "{team} is having a perfect day: {soil_t} and {moist}. The best worm farmers check every day even when nothing's wrong. That's how you spot changes early.",
     "Worm paradise at {team} ({soil_t}, {moist}). Worms can live for years in good conditions. Some red wigglers have lived over 4 years!",
     "{team}: just right on temperature ({soil_t}) and moisture ({moist}). Keep doing what you're doing.",
     "Good news is still news: {team}'s bedding is a comfy {soil_t} and nicely damp ({moist}).",
     "{team}'s worms are thriving ({soil_t}, {moist}). Happy worms make cocoons, and each cocoon hatches 2–3 baby worms in about three weeks.",
     "Another good day at {team}: {soil_t}, {moist}. Boring for reporters, brilliant for worms."]);

  add('storm-brewing', { air_p: COLD, air_h: WET }, 40, 'stormy',
    ["Storm Clouds Over {team}?", "{team} Senses a Storm", "Weather Watch: {team}", "{team} Barometer and Humidity Agree: Rain?", "{team} Battens Down the Hatches", "Something Brewing Over {team}", "{team} Feels a Change in the Weather"],
    ["Low pressure ({air_p}) and high humidity ({air_h}) at {team}: classic storm weather. Look out of the window. Is it raining?",
     "{team}: pressure {air_p}, humidity {air_h}. Falling pressure plus damp air often means rain within a day. Your bin is a weather forecaster!",
     "Weather watch at {team}: {air_p} and {air_h}. Sailors used to read these exact signs to decide whether to go to sea.",
     "{team}'s air is heavy with water ({air_h}) and the pressure is low ({air_p}). Storm brewing?",
     "{team}: {air_p}, {air_h}. Worms come up to the surface after heavy rain. Some scientists think it's to travel safely over wet ground.",
     "{team}'s barometer and humidity agree: wet weather on the way ({air_p}, {air_h}).",
     "Something's brewing at {team} ({air_p}, {air_h})."]);

  add('lost-underground', { soil_t: ['stopped'], moist: ['stopped'] }, 85, 'missing',
    ["{team} Loses Contact With the Underground", "Both Probes Vanish at {team}", "{team}: Total Underground Blackout", "The Great {team} Disappearance", "Mission Control Loses {team}'s Probes", "{team} Bedding Goes Dark", "{team}: Two Probes, Zero Readings"],
    ["Both of {team}'s underground probes, soil temperature and moisture, have stopped at once. When two sensors fail together, look for what they share: the board, its power, or a cable that got yanked. Locals blame a giant worm. Scientists blame the cable.",
     "Total blackout below ground at {team}. Two probes failing at the same moment is no coincidence. Was the bin moved or the board bumped?",
     "{team}'s probes have both gone silent. Rumour: the worms have tunnelled to the other side of the world and taken the probes as souvenirs. Truth: probably a loose connection. Check where the wires meet the board.",
     "Mission control has lost both of {team}'s underground probes. Engineers call this a 'common-mode failure': one cause, two symptoms. Find the one cause.",
     "The bedding at {team} has gone dark: no temperature, no moisture. Check the board is powered and the probe cables are plugged in.",
     "{team} can no longer feel its own soil. Both probes stopped. Investigate the board and its cables.",
     "Two probes, zero readings at {team}. Something they share has come loose."]);

  add('everything-wrong', { soil_t: ['xhi', 'xlo'], moist: ['xhi', 'xlo'] }, 75, 'panic',
    ["EMERGENCY at {team}", "{team}: Worms Call for Backup", "All Hands (and Hearts) on Deck at {team}", "{team} Bin in Crisis", "Code Red at {team}", "{team} Needs a Hand. Worms Don't Have Any.", "{team}: The Worst Day Ever?"],
    ["Everything's going wrong at {team}: the temperature ({soil_t}) and the moisture ({moist}) are both extreme. Worms have no hands to fix it themselves, but they do have five pairs of hearts, all of them worried. Please help today.",
     "Code red at {team}: {soil_t} and {moist}. Two extremes at once is serious for worms. Fix the temperature first (move the bin), then the moisture.",
     "{team}'s worms are calling for backup ({soil_t}, {moist}). They'd lend a hand, but they haven't got one. You'll have to.",
     "{team} is in crisis: {soil_t} and {moist}. Check the bin today, and check it again tomorrow.",
     "All hands on deck at {team} ({soil_t}, {moist}). Worms: zero hands. Team: plenty. Go!",
     "{team}'s bedding is at {soil_t} with {moist} moisture. Both are far from what worms need. This is the most important bin in the class today.",
     "The worst conditions in the class are at {team} ({soil_t}, {moist}). Every worm in the bin is counting on you."]);

  add('probe-in-the-air', { moist: ['glitch'], soil_t: OK.concat(['lo', 'hi']) }, 50, 'confused',
    ["{team}'s Moisture Probe Takes a Walk", "{team}: One Probe in, One Probe Out?", "Escape Attempt by {team}'s Moisture Probe", "{team} Probe Spotted Outside the Soil", "{team}: Temperature Fine, Moisture Fictional", "Is {team}'s Probe Sunbathing?", "{team} Probe Climbs Out for Some Air"],
    ["{team}'s temperature probe reads normally ({soil_t}), but the moisture probe says {moist}, the number it gives when it isn't in soil at all. Has it worked its way out of the bedding? Push it back in.",
     "Escape attempt at {team}: the moisture probe is reading {moist} while the soil temperature ({soil_t}) looks fine. Probes get pushed up when worms and food shift the bedding.",
     "{team}: soil temperature {soil_t} (believable), moisture {moist} (not believable). The moisture probe needs to be fully buried to work.",
     "Is {team}'s moisture probe sunbathing? It reads {moist}, just like a probe sitting in air. Bury it again.",
     "{team}'s moisture probe is having an adventure ({moist}). The temperature probe is staying put ({soil_t}). One of them is doing its job.",
     "One probe in, one out at {team}? Temperature {soil_t}, moisture {moist}.",
     "{team}: the moisture probe reads {moist}. If it's in the bedding, check its wire; if it's not, put it back."]);

  add('fair-weather', { air_p: HOT, air_t: OK }, 20, 'sunny',
    ["Fair Weather at {team}", "{team}: Clear Skies Ahead", "Sunny Disposition at {team}", "{team} Basks in Fair Weather", "Picnic Weather at {team}", "{team} Barometer Smiles", "{team}: Settled and Pleasant"],
    ["High pressure ({air_p}) and comfortable air ({air_t}) at {team}: settled, fair weather. A good day to be a worm.",
     "{team}: {air_p} and {air_t}. High pressure means sinking air, and sinking air means few clouds.",
     "Clear skies forecast at {team} ({air_p}).",
     "{team} sits under high pressure ({air_p}) with pleasant air ({air_t}).",
     "Settled weather at {team}: {air_p}, {air_t}.",
     "{team}'s barometer reads {air_p}: picnic weather (not for worms, they hate picnics).",
     "Fair and pleasant at {team} ({air_t})."]);
})((typeof window !== "undefined" ? window : globalThis).News);
