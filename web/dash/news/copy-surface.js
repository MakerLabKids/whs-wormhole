/* Newsroom copy: THE SURFACE (the VL53 laser on the lid, pointing down at the bedding).
   The number is the DISTANCE from the lid to the top of the bedding, so a BIG number means a LOW
   surface (the bin is emptier: food eaten, bedding settled) and a SMALL number a HIGH one (just fed,
   freshly fluffed, or very full). So in this file "hi" is a sunken surface and "lo" a raised one.
   RULES FOR THESE LINES: a state line says where the surface IS, never that it is rising or sinking
   (trends, feedings and lifted lids are copy-events.js's job, unless the line uses {diff}, which states
   the real change). hi and lo can be RELATIVE (the lowest or highest fifth of a class), so never "the
   fullest" or "the emptiest bin" as fact, and never claim what the worms did: a low surface may be
   eaten down, settled, or a bin that was never filled much, and a very big number can be a lifted lid.
   The science: the sensor times a pulse of invisible infrared laser light going down and bouncing
   back. Light travels 30 cm in a billionth of a second, so it is timing billionths of seconds.
   Worms eat their way through food and bedding and turn it into castings, which take up less room,
   so a working bin's surface tends to sink slowly. A reading of 0 or a huge number means the laser saw
   nothing it could measure (blocked, or pointing at a far-away floor). */
(function (N) {
  N.copy.sensors.surface = {
    head: {
      xlo: ["{team} Bin Full to the Brim", "Mount Compost Rises in {team}", "{team} Bedding Reaches for the Sky", "Something Is Very Close to {team}'s Laser", "{team}: Packed to the Lid", "{team} Bin Brimming at {v}", "Who's Standing on {team}'s Sensor?", "Standing Room Only in {team}", "{team}: The Ceiling Is Right There"],
      lo: ["{team}: Fuller Than Most", "{team} Bedding Rides High", "{team} Has a Well-Stocked Bin", "{team} Surface Close to the Lid at {v}", "{team}: Plenty on the Menu", "High Ground at {team}", "{team} Keeps Its Bin Full", "{team}: A Short Drop to the Bedding", "Not Much Headroom at {team}"],
      ok: ["{team} Surface in the Middle", "Business as Usual at {team}'s Surface", "{team} Bedding Level Just Right", "{team}: No Peaks, No Pits", "Level-Headed Worms at {team}", "{team} Surface Sits at {v}", "Flat and Fine at {team}", "{team}: A Comfortable Middle Level", "Goldilocks Level at {team}: {v}"],
      hi: ["{team} Surface Sits Low", "{team}: Plenty of Headroom", "{team} Bedding {v} Below the Lid", "{team}: Lots of Room Above the Bedding", "{team} Could Use a Top-Up", "{team}: Lower Than Most", "Deep Breath Above {team}'s Bedding", "{team}: Spacious Upstairs", "A Long Look Down at {team}"],
      xhi: ["{team} Bin Sits Very Low", "{team}: Where Did All of the Bedding Go?", "{team} Bedding Far From the Lid", "Lots of Empty Space in {team}", "{team} Laser Looks a Long Way Down", "{team}: Refill Required", "{team}: Is the Lid Off?"],
      stopped: ["{team} Laser Goes Dark", "{team} Surface Sensor Stops", "Missing: {team}'s Laser Eye", "{team} Can't See Its Own Bedding", "{team} Distance Sensor Silent", "{team} Laser Takes a Break", "{team}: The Lid Has Lost Its Eye"],
      glitch: ["{team} Laser Sees Nothing at All", "{team} Surface Reads {v}: Bottomless Bin?", "{team} Laser Lost in Space", "Infinity Spotted Inside {team}", "{team} Surface Sensor Confused", "{team} Bin Suddenly Bottomless", "{team} Laser Measures a Black Hole"]
    },
    story: {
      xlo: [
        "{team}'s bedding is just {v} from the lid: the bin is about as full as it gets. Is there room for air? Worms need breathing space above the bedding too.",
        "The laser at {team} sees something only {v} away. Either the bin is brimming, or something (a hand? a curious worm?) is right under the sensor.",
        "{team} is packed: the surface is {v} below the lid[, {diff}]. A full bin is a bin with plenty to work with, but go easy on new food until the worms have made some room.",
        "Mount Compost at {team} stands {v} below the lid. The laser times light bouncing back. At this distance, the round trip takes well under a billionth of a second.",
        "{team} reads {v}: very full. Fresh food and bedding pile up fast, then tend to settle as the worms and bacteria work through them.",
        "Surface alert at {team}: {v}. If the bin really is this full, it might be time to think about harvesting some castings.",
        "Only {v} between {team}'s lid and the bedding. If the worms could comment, they'd say the view is lovely but the ceiling is low.",
        "A reading of {v} at {team} is a very short trip for a laser: light covers the round trip in well under a billionth of a second. The bin, meanwhile, is close to the lid.",
        "Headroom report from {team}: {v}, which is not much. Make sure the lid still closes and the top layer isn't pressed against it.",
        "{team}'s bin is nearly eye to eye with its laser at {v}. A reminder that worms like air above their bedding, and fresh bedding piled to the lid doesn't leave much.",
        "Only {v} of air between the lid and the bedding at {team}. That's tighter than the back row of a school bus, and the worms didn't ask for it."
      ],
      lo: [
        "{team}'s surface is high, {v} below the lid. Fresh food, freshly fluffed bedding or just a well-filled bin all look like this.",
        "Well stocked at {team}: the bedding is {v} from the lid[, {diff}]. Plenty of bedding and food to work with.",
        "{team} has a fuller bin than most ({v} to the surface). Worms tend to work it down over time, so it's worth watching the number.",
        "{team} reads {v}. A high surface is normal after feeding or fluffing. Watch how it changes over the next few days; that's a rough measure of how fast your worms eat!",
        "The laser at {team} says the bedding is {v} away. A full-ish bin has plenty for the worms to work through.",
        "{team}'s surface is high ({v}). Science project: measure how many millimetres it changes in a week.",
        "Fully loaded at {team}: {v} to the surface. Not packed, but certainly not hungry.",
        "Sports desk: {team} holds the high ground with {v} between lid and bedding. In the Headroom League, lower numbers mean a fuller bin.",
        "{team}: {v} to the surface. The bin is on the full side, and a full bin has two ways to go: feed less, or harvest some.",
        "Forecast for {team}: bedding level high ({v}), with scattered worms and a chance of castings later in the season.",
        "Stand on the lid of {team}'s bin (please don't) and you'd find the bedding only {v} below. Full enough that the laser has a short commute."
      ],
      ok: [
        "{team}'s surface sits {v} below the lid, a nice middle level. Not overflowing, not running out.",
        "Middle-of-the-road surface at {team} ({v})[, {diff}]. A middle level means there's room above and bedding below.",
        "{team}: {v} from lid to bedding. The laser on the lid uses invisible infrared light, so it works in the dark (which is just as well).",
        "Surface check at {team}: {v}. Everything at a sensible height.",
        "{team}'s bedding level is {v}[, between {min} and {max} today]. Not a peak, not a pit.",
        "{team} reads {v} to the surface. A bin with room above and bedding below is a good place to be a worm.",
        "No peaks, no pits at {team}: the surface is {v} below the lid.",
        "Fun fact from {team}: the laser's pulse takes about a billionth of a second to make the trip to the bedding and back, and the bedding is {v} down. The worms are not in a hurry.",
        "{team}: {v} down to the bedding. Like a well-organised bookshelf, it's neither stuffed nor bare.",
        "Level report from {team}: {v}, which sits comfortably between 'brimming' and 'hungry'.",
        "The laser at {team} has been looking down at the bedding and reports {v}: nothing alarming, nothing exciting, a perfectly decent surface."
      ],
      hi: [
        "{team}'s surface sits low, {v} below the lid. Worms turn food into castings, which take up less room than scraps, so working bins tend to sink slowly. Or the bin simply hasn't been filled much.",
        "Plenty of headroom at {team}: {v} from the lid[, {diff}]. A lower surface can mean busy worms, settled bedding, or a bin that was never full. A feed might be due.",
        "{team}'s surface is lower than most today ({v} to the surface). The bin could use a top-up of bedding or food, depending on what the worms are short of.",
        "The laser at {team} has to look a long way down: {v}. Castings take up less room than the scraps they came from, so a bin that's been working tends to shrink.",
        "{team}'s bedding sits well below the lid ({v}). If it feels thin, top up with fresh bedding and a little food.",
        "{team} reads {v}. A low surface: roomy for the worms, but not much to eat or hide in. Check how the bedding and food look.",
        "{team}'s surface is a little way down ({v}). Measure again tomorrow to see if it stays put.",
        "Quote from a worm at {team}: 'It's roomy up here. Almost too roomy.' The laser measures {v} to the bedding.",
        "Roomy at {team}: {v} between lid and bedding. Worms tend to like a deep layer to burrow into, so a top-up of bedding is often a kindness.",
        "{team}: {v} to the bedding. Like a half-empty bus, it's comfortable but suspiciously quiet. Time to see if the worms are hungry?",
        "The lid at {team} has a nice long view down to the bedding: {v}. If it's a bit thin, shredded paper or cardboard makes a cheap and cheerful top-up."
      ],
      xhi: [
        "{team}'s surface is way down, {v} below the lid. The bin is nearly empty, or the laser isn't seeing the bedding. Add bedding (shredded paper, cardboard) and some food.",
        "Rock bottom at {team}: {v}[, {diff}]. Either the worms have eaten a lot, the bedding has packed down hard, or the lid was off and the laser looked past the bin. Check, then top up.",
        "{team} reads {v}: the laser is looking a long way for the bedding. Worms need at least a few centimetres of bedding to burrow in.",
        "Hunger warning at {team} ({v} to the surface). A bin this low may be short of food and bedding. Hungry worms tend to eat their own bedding, then slow down.",
        "The bin at {team} reads {v}: a long way down. Is it time to start a new layer of bedding?",
        "The bedding at {team} is {v} from the lid. That's a long way down for a worm's dinner to fall. Fill it up!",
        "Where did it all go? {team}'s surface is {v} below the lid. Check the bin: a big number can also mean the lid is lifted or the laser is pointing past the bedding."
      ]
    }
  };
  var S = N.copy.sensors.surface;
  S.story.stopped = [
    "The laser on {team}'s lid has gone dark. Without it, nobody knows how full the bin is. Rumour says a worm put a sock over it. Check the sensor's wires first.",
    "{team}'s distance sensor stopped answering. It worked before, so something changed. Was the lid taken off and put back?",
    "Missing: one laser eye, last seen looking down into {team}. If found, please plug it back in.",
    "{team} can't see its own bedding today. The laser sensor talks on the same two wires as the air sensor. Check those connections.",
    "The surface sensor at {team} has gone quiet. Theories range from 'worm sabotage' to 'loose plug'. Science says: check the plug.",
    "{team}'s laser is on a break. Lasers don't get tired, though, so someone should find out why.",
    "Without its laser, {team} has to measure the bedding the old-fashioned way. Grab a ruler!"
  ];
  S.story.glitch = [
    "{team}'s laser reports {v}, as if the bin had no bottom. The sensor gives a nonsense number when its light doesn't bounce back. Is something covering it, or is it tilted?",
    "Bottomless bin at {team}? The laser reads {v}. More likely, the lid is off and the laser is measuring the floor. Or nothing at all.",
    "{team}'s surface reading ({v}) is impossible for a bin this size. Check the sensor is still pointing straight down.",
    "The laser at {team} says {v}. Lasers can be fooled by shiny or very dark surfaces, or by a smudge on the sensor's tiny window. Give it a gentle wipe.",
    "Infinity spotted in {team}: {v}. Our science desk thinks the laser's light isn't coming back. Check the lid.",
    "{team} reports {v} to the surface. Either the worms have dug to the other side of the world, or the sensor is confused.",
    "The laser at {team} has lost the plot ({v}). Is it pointing at the bedding?"
  ];
  S.brief = {
    xlo: ["The bin is full to the brim ({v} to the surface).", "Surface just {v} from the lid: very full.", "Bedding nearly touching the lid ({v}).", "Surface {v}: no room left.", "Very full bin ({v}).", "Surface {v}: time to harvest?", "Bin brimming ({v})."],
    lo: ["The bin is well stocked ({v} to the surface).", "Surface high at {v}.", "Plenty on the menu ({v}).", "Surface {v}: a fuller bin.", "Bedding riding high ({v}).", "Surface close to the lid ({v}).", "Full bin ({v})."],
    ok: ["Surface at {v}: a nice middle level.", "Bedding level fine ({v}).", "Surface {v}: just right.", "Surface sitting at {v}.", "Bedding level {v}: neither full nor bare.", "Surface {v}: comfortable.", "Level surface ({v})."],
    hi: ["The surface sits low ({v}).", "Bedding well down ({v}).", "Surface {v}: a feed or top-up might help.", "Plenty of headroom ({v}).", "Surface low at {v}.", "Bedding sits low ({v}).", "Surface {v}: roomy up top."],
    xhi: ["The bin is nearly empty ({v})!", "Surface at rock bottom ({v}).", "Bedding far from the lid ({v}).", "Surface {v}: refill now.", "Very empty bin ({v}).", "Surface {v}: feeding time?", "Surface {v}: empty, or the lid is off."],
    stopped: ["The surface laser has gone dark.", "No surface reading: check the laser.", "Surface sensor stopped answering.", "Surface unknown today.", "The lid laser needs a look.", "Surface sensor: radio silence.", "Laser missing in action."],
    glitch: ["The surface laser reads {v}: impossible.", "Surface {v}? The laser is confused.", "Laser sees nothing ({v}).", "Surface reading nonsense ({v}).", "Laser lost ({v}): is it pointing down?", "Surface {v}: wipe the laser's window.", "Bottomless bin reading ({v})."]
  };

  /* ---------------------------------------------------------------- light and sound (no bin has them yet: hidden) */
  var short = function (what) {
    return {
      head: {
        xlo: ["Total Darkness at {team}"], lo: ["Dim Times at {team}"], ok: ["{team} " + what + " Just Right"], hi: ["Bright Times at {team}"], xhi: ["Blinding at {team}"],
        stopped: ["{team} " + what + " Sensor Gone"], glitch: ["{team} " + what + " Sensor Confused"]
      },
      story: {
        xlo: ["{team} reads {v}."], lo: ["{team} reads {v}."], ok: ["{team} reads {v}."], hi: ["{team} reads {v}."], xhi: ["{team} reads {v}."],
        stopped: ["The " + what.toLowerCase() + " sensor at {team} stopped answering."], glitch: ["The " + what.toLowerCase() + " sensor at {team} reads {v}, which can't be right."]
      }
    };
  };
  N.copy.sensors.light = short('Light');
  N.copy.sensors.light.story.xhi = ["{team}'s light sensor reads {v}. Worms hate light: their skin has light-sensing cells, and bright light can hurt them. Close the lid!"];
  N.copy.sensors.sound = short('Sound');
})((typeof window !== "undefined" ? window : globalThis).News);
