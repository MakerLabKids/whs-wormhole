/* Newsroom copy: THE SURFACE (the VL53L0X laser on the lid, pointing down at the bedding).
   The number is the DISTANCE from the lid to the top of the bedding, so a BIG number means a LOW
   surface (the bin is emptier: food eaten, bedding settled) and a SMALL number a HIGH one (just fed,
   freshly fluffed, or very full). So in this file "hi" is a sunken surface and "lo" a raised one.
   The science: the sensor times a pulse of invisible infrared laser light going down and bouncing
   back. Light travels 30 cm in a billionth of a second, so it is timing billionths of seconds.
   Worms eat their way through food and bedding and turn it into castings, which are denser, so a
   working bin's surface slowly sinks. A reading of 0 or a huge number means the laser saw nothing
   it could measure (blocked, or pointing at a far-away floor). */
(function (N) {
  N.copy.sensors.surface = {
    head: {
      xlo: ["{team} Bin Full to the Brim", "Mount Compost Rises in {team}", "{team} Bedding Reaches for the Sky", "Something Is Very Close to {team}'s Laser", "{team}: No Room at the Inn", "{team} Bin Overflowing at {v}", "Who's Standing on {team}'s Sensor?"],
      lo: ["{team} Well Stocked", "Fresh Delivery at {team}", "{team} Bedding Riding High", "Mealtime at {team}?", "{team} Surface Up to {v}", "{team}: Plenty on the Menu", "{team} Is the Fullest Bin in Class"],
      ok: ["{team} Surface Steady", "Business as Usual at {team}'s Surface", "{team} Bedding Level Just Right", "{team}: No Peaks, No Pits", "Level-Headed Worms at {team}", "{team} Surface Holds at {v}", "Flat and Fine at {team}"],
      hi: ["{team} Surface Sinking", "The Great {team} Disappearing Act", "{team} Worms Eat Their Way Down", "{team} Bedding Shrinks to {v} Below the Lid", "Food Vanishing at {team}", "{team} Could Use a Top-Up", "{team}: Emptiest Bin in Class"],
      xhi: ["{team} Bin Nearly Empty", "Where Did All of {team}'s Bedding Go?", "{team} Surface Hits Rock Bottom", "Famine Fears at {team}", "{team} Laser Can Barely See the Bedding", "{team}: Refill Required", "{team} Worms Have Eaten Everything"],
      stopped: ["{team} Laser Goes Dark", "{team} Surface Sensor Stops", "Missing: {team}'s Laser Eye", "{team} Can't See Its Own Bedding", "{team} Distance Sensor Silent", "{team} Laser Takes a Break", "{team}: The Lid Has Lost Its Eye"],
      glitch: ["{team} Laser Sees Nothing at All", "{team} Surface Reads {v}: Bottomless Bin?", "{team} Laser Lost in Space", "Infinity Spotted Inside {team}", "{team} Surface Sensor Confused", "{team} Bin Suddenly Bottomless", "{team} Laser Measures a Black Hole"]
    },
    story: {
      xlo: [
        "{team}'s bedding is just {v} from the lid: the bin is about as full as it gets. Is there room for air? Worms need breathing space above the bedding too.",
        "The laser at {team} sees something only {v} away. Either the bin is overflowing, or something (a hand? a curious worm?) is right under the sensor.",
        "{team} is packed: the surface is {v} below the lid[, {diff}]. A full bin is a fed bin, but go easy on new food until the worms catch up.",
        "Mount Compost at {team} has reached {v} below the lid. The laser times light bouncing back. At this distance, the round trip takes under a billionth of a second.",
        "{team} reads {v}: very full. Fresh food piles up fast, then sinks as the worms eat it and bacteria break it down.",
        "Surface alert at {team}: {v}. If the bin is truly this full, it might be time to harvest some castings.",
        "Only {v} between {team}'s lid and the bedding. The worms report the view is lovely but the ceiling is low."
      ],
      lo: [
        "{team}'s surface is riding high, {v} below the lid. Fresh food or fluffed bedding usually does that.",
        "Well stocked at {team}: the bedding is {v} from the lid[, {diff}]. Plenty to eat.",
        "{team} is the fullest bin in class today ({v} to the surface). Expect it to sink as the worms get to work.",
        "{team} reads {v}. A raised surface right after feeding is normal. Watch how fast it goes down; that's how fast your worms eat!",
        "The laser at {team} says the bedding is {v} away. Full bin, happy worms.",
        "{team}'s surface is high ({v}). Science project: measure how many millimetres it sinks in a week.",
        "Fully loaded at {team}: {v} to the surface."
      ],
      ok: [
        "{team}'s surface sits {v} below the lid, a nice middle level. Not overflowing, not running out.",
        "Steady surface at {team} ({v})[, {diff}]. A steady level means food is going in about as fast as it's being eaten.",
        "{team}: {v} from lid to bedding. The laser on the lid uses invisible infrared light, so it works in the dark (which is just as well).",
        "Surface check at {team}: {v}. Everything at a sensible height.",
        "{team}'s bedding level holds at {v}[, between {min} and {max} today]. Steady as she goes.",
        "{team} reads {v} to the surface. The worms are eating and the bin is keeping up.",
        "No peaks, no pits at {team}: the surface is {v} below the lid."
      ],
      hi: [
        "{team}'s surface has sunk to {v} below the lid. The worms are eating their way down, turning food into castings, which take up less room.",
        "Disappearing food at {team}: {v} from the lid[, {diff}]. A sinking surface means busy worms. Time for a feed?",
        "{team} is the emptiest bin in class today ({v} to the surface). The worms might be hungry.",
        "The laser at {team} has to look a long way down: {v}. Worm castings are denser than food scraps, so a working bin always shrinks.",
        "{team}'s bedding level is dropping ({v}). Top up with fresh bedding and a little food.",
        "{team} reads {v}. Sinking surface, growing appetite. Feed the worms!",
        "{team}'s surface is getting lower ({v}). Measure again tomorrow to see how fast it's going."
      ],
      xhi: [
        "{team}'s surface is way down, {v} below the lid. The bin is nearly empty. Add bedding (shredded paper, cardboard) and some food.",
        "Rock bottom at {team}: {v}[, {diff}]. Either the worms have eaten everything, or the bedding has packed down hard. Either way, it needs topping up.",
        "{team} reads {v}: the laser can barely see the bedding. Worms need at least a few centimetres of bedding to burrow in.",
        "Famine warning at {team} ({v} to the surface). Hungry worms eat their own bedding, then slow down. Feed them.",
        "{team}'s bin is almost empty at {v}. Is it time to start a new layer of bedding?",
        "The bedding at {team} is {v} from the lid. That's a long way down for a worm's dinner to fall. Fill it up!",
        "Where did it all go? {team}'s surface is {v} below the lid. The worms say 'yum'."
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
    lo: ["The bin is well stocked ({v} to the surface).", "Surface high at {v}.", "Plenty on the menu ({v}).", "Surface {v}: freshly fed?", "Bedding riding high ({v}).", "Surface up ({v}).", "Full bin ({v})."],
    ok: ["Surface steady at {v}.", "Bedding level fine ({v}).", "Surface {v}: just right.", "Surface holding at {v}.", "Bedding level {v}: no change.", "Surface {v}: steady.", "Level surface ({v})."],
    hi: ["The surface is sinking ({v}).", "Bedding going down ({v}).", "Surface {v}: feed soon?", "Food vanishing ({v}).", "Surface low at {v}.", "Bedding shrinking ({v}).", "Surface {v}: hungry worms?"],
    xhi: ["The bin is nearly empty ({v})!", "Surface at rock bottom ({v}).", "Bedding almost gone ({v}).", "Surface {v}: refill now.", "Very empty bin ({v}).", "Surface {v}: famine alert.", "Bin running out ({v})."],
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
