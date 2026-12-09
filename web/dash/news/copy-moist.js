/* Newsroom copy: SOIL MOISTURE (the capacitive probe in the bedding).
   RULES FOR THESE LINES: a state line says where the reading IS, never where it is going (no rising,
   drying, soaking up: trends belong to copy-events.js, unless the line uses {diff}, which states the
   real change). hi and lo can be RELATIVE (the wetter fifth of a class, even at 62 against 58 %), so
   they must read true for a slightly wetter bin and for a soggy one: "the wet side", never a flood.
   Worm behaviour is "tend to", never "have started". The class's hi is one of the top fifth, so never
   "the wettest bin" as fact. The reading is the probe's % of wet, not a lab measurement: the extreme
   states can be a probe problem as well as a bin problem, and the lines say so.
   The science: worms have no lungs; oxygen soaks in through their damp skin, so they must stay
   moist, and a worm's body is about 75-90 % water. Good bedding feels like a wrung-out sponge.
   Too wet and the air spaces fill with water: no oxygen, the bin starts to smell (anaerobic
   bacteria), and worms tend to climb the walls to escape. Too dry and worms dry out and stop. A capacitive
   probe measures how well the soil stores electric charge, which water changes a lot; a probe
   that is unplugged or sitting in air reads the very top or bottom of its scale (100 % or 0 %). */
(function (N) {
  N.copy.sensors.moist = {
    head: {
      xlo: ["Drought Declared at {team}", "{team} Bedding Drier Than a Cracker", "Desert Conditions Reported in {team}", "Worms in {team} Would Like Water, Urgently", "{team}: Dusty Days", "{team} Moisture Sits at Rock Bottom: {v}", "Camels Spotted Near {team}"],
      lo: ["{team} Might Like a Drink", "{team} Bedding on the Dry Side", "{team} Worms Eye the Water Bottle", "A Touch Dry at {team}", "{team}: On the Dry Side at {v}", "Spray Bottle Wanted at {team}", "Dry-Side Report: {team} at {v}", "A Sip of Water Would Suit {team}", "{team}: Damp, but Not Very"],
      ok: ["Wrung-Out Sponge Perfection at {team}", "{team} Moisture Just Right", "{team} Bedding Damp in All the Right Ways", "No Puddles, No Dust: {team} Gets It Right", "{team} Worms Should Be Breathing Easy", "Nicely Moist at {team} ({v})", "{team}: A Masterclass in Moisture", "{team}: Damp Enough, Dry Enough", "Squeeze Test Passed: {team} at {v}", "Goldilocks Moisture at {team}"],
      hi: ["{team} Bedding on the Soggy Side", "Bring Your Wellies to {team}", "{team} Worms Practise Their Swimming", "{team}: Wetter Than Most at {v}", "Damp Report: {team} Runs Wet", "{team} Bedding: A Wetter Kind of Cosy", "Umbrella Optional at {team}", "Puddle Patrol Visits {team}", "{team}: Wet Side of the Bunch"],
      xhi: ["FLOOD WARNING: {team}", "Swamp Conditions Reported at {team}", "Time to Check for Wall-Climbing Worms at {team}", "{team} Declared a Wetland", "Lifeboats Dispatched to {team}", "{team} Waterlogged at {v}", "Sniff Test Needed at {team}: Very Wet"],
      stopped: ["{team} Moisture Probe Goes Missing", "The Probe That Wasn't There: {team}", "{team} Can't Tell Wet From Dry Today", "Moisture Mystery at {team}", "{team} Probe Stops Answering", "Silence From {team}'s Moisture Probe", "{team}: Is the Probe Even Plugged In?"],
      glitch: ["{team} Probe Reports {v}: Lake or Open Air?", "{team} Moisture Sensor Takes Day Off", "Moisture Probe at {team} Under Investigation", "{team} Reads a Perfect {v}. Too Perfect.", "Suspiciously Round Number at {team}", "{team} Probe Answering From Another Dimension", "Probe or Prankster? {team} Reads {v}", "{team}: {v} Moisture, and the Probe Is Not Talking Sense", "Probe Pinned at {v} in {team}"]
    },
    story: {
      xlo: [
        "{team}'s bedding is down to {v} moisture. Worms breathe through their skin, and dry skin can't take in oxygen. Add water a little at a time with a spray bottle until the bedding feels like a wrung-out sponge.",
        "Drought conditions at {team}: {v}[, {diff}]. A worm's body is about 80 % water, and the bin needs to be damp to keep it that way. Mist the bedding and feel it with your fingers.",
        "The worms of {team} have formed a queue at the imaginary water fountain. Moisture is {v}. Dry worms tend to curl up and stop eating. Time to water.",
        "At {v} moisture, {team} is drier than worms can stand. Did the lid come off? Is the bin by a heater? Dry air pulls water out of bedding fast.",
        "{team} reads {v}. Worm fact: worms make slime (mucus) to keep their skin wet, but they can't make enough in a desert. Bring a spray bottle. (If the bedding feels damp, the probe may be sitting in an air pocket: push it down.)",
        "Parched: {team} at {v}[, as low as {min} at {tmin}]. Dry bedding also slows the bacteria that break the food down, so composting tends to slow to a crawl.",
        "{team}'s bin is so dry the worms would be telling camel jokes. Moisture: {v}. Water it, gently, today.",
        "Moisture detective report from {team}: {v}. Use the oldest sensor in the world, your fingers. Bedding that crumbles in your hand is too dry; the probe is probably right.",
        "A reading of {v} at {team} means either the bedding is very dry or the probe has been lifted out of it. Both are quick to check, and only one needs a watering can."
      ],
      lo: [
        "{team} is on the dry side at {v}[, {diff}]. Not an emergency, but the worms would probably like a little spritz. Aim for wrung-out-sponge damp.",
        "A bit thirsty at {team}: {v}. Feel the bedding: if it crumbles and doesn't clump, it needs water.",
        "{team} is on the drier side at {v}. Moist food scraps (like melon rind or lettuce) add water as well as food.",
        "Moisture at {team} is {v}. Dry bedding pulls water out of worm skin, the way a sponge soaks up a spill.",
        "{team}: {v}. Check the lid is on. A covered bin keeps its moisture much longer.",
        "A little dry at {team} ({v}). Worms tend to prefer the damp layers, so they may be lower down than usual.",
        "{team} reads {v}. A handful of damp shredded paper on top can lock in moisture like a blanket.",
        "Weather desk for {team}: moisture {v}, a dry-ish forecast, and a high chance of a spray bottle being useful.",
        "Quote from a worm at {team}: 'Damp is a lifestyle, and I'd like a bit more of it.' The probe says {v}. A light mist is enough; do it little by little.",
        "{team} sits at {v}, drier than the wrung-out-sponge ideal. A worm is mostly water, so a bin that stays damp keeps its worms happy.",
        "Science corner at {team} ({v}): water changes how well soil holds electric charge, which is how the probe works. Drier bedding tends to hold less. You can test it with your fingers: squeeze, and look for drops."
      ],
      ok: [
        "{team}'s bedding reads {v}, which is in the good range. Damp, not dripping: worm skin stays moist and oxygen gets through.",
        "Moisture at {team}: {v}[, {diff}]. Bacteria, fungi and worms all work best in damp (not wet) conditions.",
        "{team} gets a gold star for moisture: {v}. To check, squeeze a handful of bedding: a couple of drops and no more is the goal.",
        "Damp and sensible at {team} ({v})[, between {min} and {max} today]. A good place to breathe through your skin.",
        "{team}'s worms, if asked, would send thanks for {v}. Damp bedding also makes tunnels easier to slide through. It's their slip-and-slide.",
        "Nothing to worry about at {team}: moisture is {v}. Keep feeding as usual.",
        "At {v}, {team} has about the moisture of a freshly squeezed sponge. A good sponge is a good bin.",
        "Moisture report, {team}: {v}. Not a desert, not a swamp, just a nicely damp place for something with no lungs.",
        "Final score from {team}: moisture {v}, dry cardboard in reserve, no puddles. A tidy performance.",
        "{team} is at {v}. Squeeze test tip: if a handful drips a lot, it's too wet; if it crumbles, too dry. In between is where worms like to live.",
        "Moisture {v} at {team}: that's the 'damp enough to breathe through, dry enough to breathe in' zone."
      ],
      hi: [
        "{team} is on the damp side at {v}[, {diff}]. A little wet is fine, but very wet bedding squeezes out the air. If it feels soggy, add some dry shredded paper.",
        "{team} runs wet at {v}. Watery food (fruit, cucumber) adds lots of water. Go easy on it if the bedding feels soggy.",
        "{team} is on the wet side at {v}. Worms need air pockets in their bedding to breathe, so fluff it up now and then.",
        "Moisture {v} at {team}. Drops on the lid are normal: water evaporates from the bedding and condenses on the cooler lid. Lots of drops means lots of water in the bin.",
        "{team} reads {v}. Wet bedding can start to smell sour when bacteria that don't need oxygen take over. Sniff test, anyone?",
        "{team}'s worms might report damp socks (they don't wear socks). Moisture: {v}. If the bedding feels soggy, dry cardboard is the fix.",
        "A squishy {v} at {team}. Worms are fairly relaxed about wet, as long as there's air in the bedding too. They'd rather not need snorkels.",
        "Wet-side report from {team}: {v}. A worm's body is mostly water, so they like a wet home, just not a drowning one.",
        "Weather desk for {team}: moisture {v}, a damp outlook, and a fair chance of cardboard being useful.",
        "{team} at {v}: wetter than most. Try the squeeze test; if more than a couple of drops come out, mix in some dry bedding.",
        "At {v}, {team} has the moisture of a sponge that's recently been through the dishes. Squeeze: if it runs, add dry stuff; if not, carry on."
      ],
      xhi: [
        "Flood warning at {team}: moisture reads {v}. Waterlogged bedding has no air, and worms tend to try to escape. Add lots of dry shredded paper or cardboard, and check the drainage. (A probe sitting in a puddle reads this high too, so squeeze a handful to check.)",
        "{team} looks like a swamp ({v})[, {diff}]. Too much water means no oxygen, and the bad-smell bacteria move in. Drain it, dry it, fluff it.",
        "Worms tend to climb the walls when the bedding is too wet, and {team} reads {v}. They're not escaping you, they're escaping the flood. Have a look at the sides of the bin.",
        "{team} reads {v} moisture. Stop adding water and wet food. Mix in dry bedding and leave the lid slightly open for a day.",
        "The {team} bin reads like a wetland at {v}. Fun for ducks, bad for worms. Their skin needs air as well as water.",
        "Waterlogged at {team}: {v}. Stinky bins are wet bins: the smell is from bacteria that live without oxygen. Dry it out and the smell goes.",
        "SOS from {team}: {v}. Wet bedding packs down flat and squeezes out the air. Dry cardboard and a good fluff are the rescue.",
        "{team} reads {v}, close to the very top of the probe's scale. Either the bin is soaked, or the probe is sitting in water. Squeeze a handful: it should give a couple of drops, not a stream.",
        "Lifeguard needed at {team}: moisture {v}. Dry shredded paper is the lifebuoy, and fluffing the bedding is the rescue swim."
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
    "The worms at {team} might say the moisture probe 'just stopped talking to us'. Detectives suspect a pulled wire or a probe pushed out of the bedding.",
    "Without its moisture probe, {team} is guessing. Use the oldest sensor in the world (your fingers) and then fix the probe."
  ];
  S.story.glitch = [
    "{team}'s moisture probe reads exactly {v}. Real bedding never sits at a perfectly round number like that. A probe that's unplugged, in the air or flooded reads the very top or bottom of its scale. Is it still buried?",
    "Suspiciously perfect: {team} reads {v} moisture. Our science desk suspects the probe is in the air, in a puddle, or not connected at all.",
    "{team}'s probe claims {v}. Either the worms have built a swimming pool (100) or a desert (0), or the probe has come loose. We're betting on the probe.",
    "The moisture probe at {team} measures how well the soil holds electric charge. Water changes that a lot. Reading exactly {v} means it's at the end of its scale. Push it back into the bedding and see.",
    "Readers ask: is {team} really {v} wet? Probably not. That's the reading a probe gives when its wire is loose or it's not in the soil. Check the plug.",
    "{team} reports {v} moisture, which is the probe's way of saying 'I can't tell any more'. Give it some soil to talk about.",
    "Breaking from {team}: probe reads {v}, and a squeeze of the bedding says 'normal damp'. Trust the squeeze, then check the probe.",
    "{team}'s probe sits at {v}. Real bedding wobbles a little as it's fed, watered and dried. A reading right at the end of the scale is a probe problem until proved otherwise.",
    "Round numbers make editors nervous. {team} reads {v} moisture. Is the probe's tip fully in the bedding, and is its wire snug? Start there.",
    "The moisture probe at {team} says {v}. If that were a diving board, it's the very end of it: not a place to stay. Pull the probe out, dry it, and re-bury it firmly.",
    "{team}'s moisture reading is pinned at {v}. A squeeze test beats a confused probe every time: grab a handful and see whether it drips, crumbles or just sits there looking damp."
  ];
  S.brief = {
    xlo: ["Moisture is a desert-dry {v}: check the bedding, or the probe.", "Moisture only {v}: bone-dry, or a probe out of the soil.", "Moisture {v}: the worms need a drink.", "Drought: just {v} moisture.", "Moisture {v}: grab the spray bottle.", "Bedding at {v}, far too dry.", "Moisture {v}: dry as dust."],
    lo: ["Moisture a little low at {v}.", "Bedding on the dry side ({v}).", "Moisture {v}: a spritz would help.", "On the dry side at {v}.", "Moisture {v}: thirsty bedding.", "A bit dry at {v}.", "Moisture {v}: drier than the sponge ideal."],
    ok: ["Moisture just right at {v}.", "Bedding nicely damp ({v}).", "Moisture {v}: wrung-sponge perfect.", "Damp, not soggy: {v}.", "Moisture a happy {v}.", "Bedding moisture {v}: spot on.", "Moisture {v}: no complaints."],
    hi: ["Moisture on the high side at {v}.", "Bedding damp at {v}.", "Moisture {v}: on the soggy side.", "A wet {v}: add dry paper if it feels soggy.", "Moisture {v}: fluff it up.", "Bedding squishy ({v}).", "Moisture {v}: wetter than most."],
    xhi: ["Moisture {v}: waterlogged, or a probe in a puddle.", "Bedding flooded at {v}.", "Moisture {v}: dry it out now.", "Swamp alert: {v}.", "Moisture {v}: too wet to breathe.", "Bedding soaking at {v}.", "Moisture {v}: worms may start climbing the walls."],
    stopped: ["The moisture probe stopped answering.", "No moisture reading: check the probe.", "Moisture probe gone quiet.", "Moisture unknown: probe silent.", "The moisture probe needs a look.", "Moisture probe: missing in action.", "Check the moisture probe's wire."],
    glitch: ["Moisture reads exactly {v}: the probe is likely loose.", "The moisture probe says {v}, which can't be right.", "Moisture {v}? Probe out of the soil?", "Suspicious moisture reading ({v}).", "The moisture probe reads nonsense ({v}).", "Moisture {v}: is the probe plugged in?", "Moisture probe confused ({v})."]
  };
})((typeof window !== "undefined" ? window : globalThis).News);
