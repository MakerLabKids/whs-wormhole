/* Newsroom copy: SOIL MOISTURE (the capacitive probe in the bedding).
   The science: worms have no lungs; oxygen soaks in through their damp skin, so they must stay
   moist, and a worm's body is about 75-90 % water. Good bedding feels like a wrung-out sponge.
   Too wet and the air spaces fill with water: no oxygen, the bin starts to smell (anaerobic
   bacteria), and worms climb the walls to escape. Too dry and worms dry out and stop. A capacitive
   probe measures how well the soil stores electric charge, which water changes a lot; a probe
   that is unplugged or sitting in air reads the very top or bottom of its scale (100 % or 0 %). */
(function (N) {
  N.copy.sensors.moist = {
    head: {
      xlo: ["Drought Declared at {team}", "{team} Bedding Drier Than a Cracker", "Desert Conditions Reported in {team}", "Worms in {team} Request Water, Urgently", "{team}: Dust Bowl Days", "{team} Moisture Hits Rock Bottom at {v}", "Camels Spotted Near {team}"],
      lo: ["{team} Could Use a Drink", "Dry Spell at {team}", "{team} Bedding on the Thirsty Side", "{team} Worms Reach for Their Water Bottles", "A Little Parched at {team}", "{team} Is the Class's Dry One Today", "Spray Bottle Wanted at {team}"],
      ok: ["Wrung-Out Sponge Perfection at {team}", "{team} Moisture Just Right", "{team} Bedding Damp in All the Right Ways", "No Puddles, No Dust: {team} Gets It Right", "{team} Worms Breathing Easy", "Perfectly Moist at {team} ({v})", "{team}: A Masterclass in Moisture"],
      hi: ["Damp Days at {team}", "{team} Bedding on the Soggy Side", "{team} Leads the Class in Wetness", "Bring Your Wellies to {team}", "{team} Worms Practise Swimming", "Moisture Rising at {team}", "{team} Bedding: More Mud Than Bed"],
      xhi: ["FLOOD WARNING: {team}", "{team} Bedding Turns to Swamp", "Worms Seen Climbing the Walls of {team}", "{team} Declared a Wetland", "Lifeboats Dispatched to {team}", "{team} Waterlogged at {v}", "Something Smells at {team}: Too Much Water"],
      stopped: ["{team} Moisture Probe Goes Missing", "The Probe That Wasn't There: {team}", "{team} Can't Tell Wet From Dry Today", "Moisture Mystery at {team}", "{team} Probe Stops Answering", "Silence From {team}'s Moisture Probe", "{team}: Is the Probe Even Plugged In?"],
      glitch: ["{team} Probe Reports {v}: Is It in a Lake?", "{team} Moisture Sensor Takes Day Off", "Moisture Probe at {team} Under Investigation", "{team} Reads a Perfect {v}. Too Perfect.", "Suspiciously Round Number at {team}", "{team} Probe Answering From Another Dimension", "Probe or Prankster? {team} Reads {v}"]
    },
    story: {
      xlo: [
        "{team}'s bedding is down to {v} moisture. Worms breathe through their skin, and dry skin can't take in oxygen. Add water a little at a time with a spray bottle until the bedding feels like a wrung-out sponge.",
        "Drought conditions at {team}: {v}[, {diff}]. A worm's body is about 80 % water, and the bin needs to be damp to keep them that way. Mist the bedding and feel it with your fingers.",
        "The worms of {team} have formed a queue at the imaginary water fountain. Moisture is {v}. Dry worms curl up and stop eating. Time to water.",
        "At {v} moisture, {team} is drier than the worms can stand. Did the lid come off? Is the bin by a heater? Dry air pulls water out of bedding fast.",
        "{team} reports {v}. Worm fact: worms make slime (mucus) to keep their skin wet, but they can't make enough in a desert. Bring a spray bottle.",
        "Parched: {team} at {v}[, as low as {min} at {tmin}]. Dry bedding also stops the bacteria that break the food down, so composting slows to a crawl.",
        "{team}'s bin is so dry the worms have started telling camel jokes. Moisture: {v}. Water it, gently, today."
      ],
      lo: [
        "{team} is on the dry side at {v}. Not an emergency, but the worms would like a little spritz. Aim for wrung-out-sponge damp.",
        "A bit thirsty at {team}: {v}[, {diff}]. Feel the bedding: if it crumbles and doesn't clump, it needs water.",
        "{team} is one of the drier bins in the class at {v}. Moist food scraps (like melon rind or lettuce) add water as well as food.",
        "Moisture at {team} is {v}. Dry bedding pulls water out of worm skin, the way a sponge soaks up a spill.",
        "{team}: {v} and drying. Check the lid is on. A covered bin keeps its moisture much longer.",
        "Slightly parched at {team} ({v}). Worms prefer the damp layers, so you'll find them lower down today.",
        "{team} reads {v}. A handful of damp shredded paper on top can lock in moisture like a blanket."
      ],
      ok: [
        "{team}'s bedding is a happy {v}. Damp, not dripping: worm skin stays moist and oxygen gets through.",
        "Moisture at {team}: {v}[, {diff}]. Bacteria, fungi and worms all work best in damp (not wet) conditions, so composting is in full swing.",
        "{team} gets a gold star for moisture: {v}. Squeeze a handful of bedding: a couple of drops and no more is perfect.",
        "Steady and damp at {team} ({v})[, between {min} and {max} today]. The worms are breathing easy.",
        "{team}'s worms send their thanks for the perfect {v}. Damp bedding also helps the worms slide through tunnels. It's their slip-and-slide.",
        "Nothing to worry about at {team}: moisture is {v}. Keep feeding as usual.",
        "At {v}, {team} has the moisture of a freshly squeezed sponge. The worms would like you to know they are very comfortable."
      ],
      hi: [
        "{team} is running damp at {v}. A little wet is fine, but wet bedding squeezes out the air. Add some dry shredded paper to soak it up.",
        "Damp days at {team}: {v}[, {diff}]. Watery food (fruit, cucumber) adds lots of water. Go easy on it for a day or two.",
        "{team} is the class's wettest bin at {v}. Worms need air pockets in their bedding to breathe, so fluff it up.",
        "Moisture {v} at {team}. If you see drops on the lid, that's water evaporating and condensing: a sign it's getting soggy.",
        "{team} reads {v}. Wet bedding can start to smell sour when bacteria that don't need oxygen take over. Sniff test, anyone?",
        "{team}'s worms report damp socks (they don't wear socks). Moisture: {v}. Dry cardboard is the fix.",
        "A squishy {v} at {team}. The worms are fine, but they'd rather not need snorkels."
      ],
      xhi: [
        "Flood warning at {team}: moisture is {v}. Waterlogged bedding has no air, and worms can drown or try to escape. Add lots of dry shredded paper or cardboard now, and check the drainage.",
        "{team} has become a swamp ({v})[, {diff}]. Too much water means no oxygen, and the bad-smell bacteria move in. Drain it, dry it, fluff it.",
        "Worms at {team} were seen climbing the walls today. That's what worms do when the bedding is too wet ({v}). They're not escaping you, they're escaping the flood.",
        "{team} reads {v} moisture. Stop adding water and wet food. Mix in dry bedding and leave the lid slightly open for a day.",
        "The {team} bin is officially a wetland at {v}. Fun for ducks, bad for worms. Their skin needs air as well as water.",
        "Waterlogged at {team}: {v}. Stinky bins are wet bins: the smell is from bacteria that live without oxygen. Dry it out and the smell goes.",
        "SOS from {team}: {v}. Wet bedding packs down flat and squeezes out the air. Dry cardboard and a good fluff are the rescue."
      ]
    }
  };
  var S = N.copy.sensors.moist;
  S.story.stopped = [
    "The moisture probe at {team} has gone silent. Local worms deny burying it. Follow its wire to the board and check it's still plugged in.",
    "{team} can't tell wet from dry today: its moisture probe stopped answering. It worked before, so something moved. Was the bin bumped?",
    "Mystery at {team}: the moisture probe has vanished from the data. One theory: it's been promoted to worm periscope. Another: a loose plug.",
    "{team}'s moisture readings dried up (the readings, not the bin, as far as we know). Check the probe's three wires.",
    "Missing: one moisture probe, answers to 'GP26', last seen reporting from {team}. If found, please plug back in.",
    "The worms at {team} report the moisture probe 'just stopped talking to us'. Detectives suspect a pulled wire or a probe pushed out of the bedding.",
    "Without its moisture probe, {team} is flying blind. Use the oldest sensor in the world (your fingers) and then fix the probe."
  ];
  S.story.glitch = [
    "{team}'s moisture probe reads exactly {v}. Real bedding never sits at a perfectly round number like that. A probe that's unplugged or out of the soil reads the very top or bottom of its scale. Is it still buried?",
    "Suspiciously perfect: {team} reads {v} moisture. Our science desk suspects the probe is in the air, in a puddle, or not connected at all.",
    "{team}'s probe claims {v}. Either the worms have built a swimming pool, or the probe has come loose. We're betting on the probe.",
    "The moisture probe at {team} measures how well the soil holds electric charge. Water changes that a lot. Reading exactly {v} means it's measuring nothing at all. Push it back into the bedding.",
    "Readers ask: is {team} really {v} wet? No. That's the reading a probe gives when its wire is loose. Check the plug.",
    "{team} reports {v} moisture, which is the probe's way of saying 'I can't feel anything'. Give it some soil to talk about.",
    "Breaking from {team}: probe reads {v}, worms report 'normal damp'. The worms win. Check the probe."
  ];
  S.brief = {
    xlo: ["Moisture is a desert-dry {v}: water it now.", "Bedding bone-dry at {v}.", "Moisture {v}: the worms are drying out.", "Drought: just {v} moisture.", "Moisture {v}: grab the spray bottle.", "Bedding at {v}, far too dry.", "Moisture {v}: dry as dust."],
    lo: ["Moisture a little low at {v}.", "Bedding drying out ({v}).", "Moisture {v}: a spritz would help.", "On the dry side at {v}.", "Moisture {v}: thirsty bedding.", "A bit dry at {v}.", "Moisture slipping to {v}."],
    ok: ["Moisture just right at {v}.", "Bedding nicely damp ({v}).", "Moisture {v}: wrung-sponge perfect.", "Damp, not soggy: {v}.", "Moisture a happy {v}.", "Bedding moisture {v}: spot on.", "Moisture {v}: no complaints."],
    hi: ["Moisture high at {v}: add dry paper.", "Bedding damp at {v}.", "Moisture {v}: on the soggy side.", "Getting wet at {v}.", "Moisture {v}: fluff it up.", "Bedding squishy ({v}).", "Moisture climbing to {v}."],
    xhi: ["Moisture {v}: waterlogged!", "Bedding flooded at {v}.", "Moisture {v}: dry it out now.", "Swamp alert: {v}.", "Moisture {v}: too wet to breathe.", "Bedding soaking at {v}.", "Moisture {v}: worms climbing the walls."],
    stopped: ["The moisture probe stopped answering.", "No moisture reading: check the probe.", "Moisture probe gone quiet.", "Moisture unknown: probe silent.", "The moisture probe needs a look.", "Moisture probe: missing in action.", "Check the moisture probe's wire."],
    glitch: ["Moisture reads exactly {v}: the probe is likely loose.", "The moisture probe says {v}, which can't be right.", "Moisture {v}? Probe out of the soil?", "Suspicious moisture reading ({v}).", "The moisture probe reads nonsense ({v}).", "Moisture {v}: is the probe plugged in?", "Moisture probe confused ({v})."]
  };
})((typeof window !== "undefined" ? window : globalThis).News);
