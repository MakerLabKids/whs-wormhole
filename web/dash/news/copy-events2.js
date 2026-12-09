/* Newsroom copy: MORE lines for the events (what changed today) and the weather desk. Adds to the
   lists in copy-events.js (load it after that file); the tokens are the same, see its header.
   Rules kept: a line claims only what its event means; soil near 21 C is a comfortable room, never
   a heat wave; every line reads well for "Bin 70" as well as "The Soil Squad". */
(function (N) {
  var E = N.copy.events, D = N.copy.desk;

  E.feast.head.push("Dinner Bell Rings at {team}", "{team} Is Up {cm}", "Fresh Layer Lands at {team}", "{team}'s Floor Rises {cm}",
    "Lunch Special at {team}", "Surface Level Up at {team}", "Supply Drop for {team}", "{team}: Buffet Now Open",
    "Worms Cheer as {team} Fills Up", "Somebody Fed {team}", "New Top Floor at {team}", "{team}'s Bin Gains {cm}");
  E.feast.story.push(
    "BREAKING: the bedding at {team} rose {rise}[ by {when}]. Eyewitness worm, quoted: \"I did not order this, but I will not send it back.\"",
    "And the crowd goes wild! {team}'s surface leaps {rise}[ around {when}] on a fresh delivery. The worms take the lead in the dinner standings.",
    "Forecast for {team}: a {cm} layer of something tasty, arriving[ around {when}], with a strong chance of nibbling by evening.",
    "Science note from {team}: the laser measured the bedding {rise} closer to the lid. Worms have no teeth, so scraps get soft first and the worms sip them down.",
    "The distance sensor at {team} did the math: {cm} less air under the lid than before[ at {when}]. Something good was added. Worms will take it from here.",
    "Local worms woke to find the ceiling {cm} closer[ by {when}]. They are choosing to call it a gift and not a squeeze.",
    "Reporters at {team} confirm a new layer of {rise}. A worm's day is mostly eating and wriggling, so this is a very good day.",
    "Headroom report: {team} has {rise} less of it[ since {when}]. Fresh food usually sits on top, and the worms come up to find it.",
    "Somebody refilled {team}[ around {when}]. The surface is {rise} higher. Rule of thumb for the cook: small meals, then wait and watch.",
    "{team}'s bin got {cm} fuller[ around {when}]. Worms eat best when the food is chopped small and spread out, so here is hoping for tiny pieces.",
    "Up {rise}! The laser at {team} tracked a fresh layer arriving[ at {when}]. Kitchen staff are not available for comment.",
    "Overnight at {team}, nothing. Then[ at {when},] the surface climbed {rise}. A food truck has pulled up, and the line of worms is slow but determined.");
  E.feast.brief.push("The bedding came up {rise}[ at {when}]: dinner arrived.", "Fresh layer spotted: {cm} up.", "The laser says {cm} less headroom than before.",
    "A delivery landed[ around {when}]: up {rise}.", "Up {rise}: the worms have something new to chew on.", "Surface level climbed {cm}[ by {when}].");

  E.peek.head.push("Lid Alert at {team}[ at {when}]", "{team} Gets a Visitor", "Surprise Light at {team}", "Hello from Above, {team}",
    "The Lid Went Up at {team}", "{team}: Open House", "Sensor Sees Sky at {team}", "{team} Has a Sunroof Moment",
    "Lights On at {team}", "A Look Inside {team}", "Roof Off at {team}[ at {when}]", "{team}: Brief Brightness");
  E.peek.story.push(
    "Lid-cam update: {team}'s laser read {far} against the usual {usual}[ at {when}]. Somebody lifted the lid. The worms, quoted: \"Is it morning? Make it stop.\"",
    "Science fact: earthworms have no eyes, but skin that senses light, and they dive away from it. When {team}'s lid lifted[ at {when}], the sensor read {far} instead of {usual}.",
    "Play-by-play at {team}: the lid goes up, the laser reads {far} (normally {usual}), the lid comes back down. A clean, quick peek. The judges give it a nine.",
    "Weather at {team}[ around {when}]: sudden brightness, with the laser seeing {far} of open air. Expect worms to head down within minutes.",
    "The reading at {team} jumped from {usual} to {far}[ at {when}]. That is not the bedding moving. That is the lid moving, and somebody on the other side of it.",
    "Somebody looked in on {team}[ at {when}]. The laser shot straight past the bedding to {far}. Worms were last seen wriggling away, in a dignified way.",
    "Open-lid log, {team}: sensor read {far} when {usual} is normal. We do not know who looked, only that they were curious. Curiosity is the whole point of this project.",
    "A short peek[ at {when}] sent {team}'s laser to {far}. The best check is a quick one: look, smile, close it, and let the worms get back to the dark.",
    "For a moment, {team}'s bin had a view. The laser read {far} instead of {usual}[ at {when}], which means the lid was up and nothing was in the way.",
    "Headline reading: {far}. Normal reading: {usual}. Explanation: a lid, lifted[ at {when}], over {team}. The worms' lawyer says it was a bright experience.",
    "{team} had company[ at {when}]: the lid went up and the laser reported {far}. Visitors are welcome. Flashlights are not.",
    "The laser at {team} saw {far} of nothing[ at {when}]. Bedding sits about {usual} down, so that was the lid, and not the worms, shifting house.");
  E.peek.brief.push("The lid was up for a moment[ at {when}]: {far} on the laser.", "A visitor lifted the lid (the laser read {far}).", "Someone looked in[ at {when}]. Worms: unamused.",
    "The laser lost the bedding for a moment and read {far}.", "Lid up, lid down: a quick look at {team}.", "One peek logged: {far} against the usual {usual}.");

  E.sink.head.push("{team} Settles Down {drop}", "Lower Floor at {team}", "{team}: Headroom Grows", "{team}'s Bedding Dips {drop}",
    "Gone Down at {team}", "{team}: Less Pile, More Dirt", "The Floor Dropped at {team}", "{team} Digests the News",
    "Somebody's Been Munching at {team}", "A Quiet Dip at {team}", "{team}: {drop} of New Space", "Castings Are Coming at {team}");
  E.sink.story.push(
    "{team}'s surface is {drop} lower than last time. Every scrap the worms eat comes out as castings, which are denser and smaller. Fewer scraps up top, more dark soil down below.",
    "The laser at {team} measures {drop} extra air under the lid. Quote from the nearest worm: \"I regret nothing.\"",
    "Down {drop}: {team}'s bedding is settling. Fluffy bedding squishes itself down as it gets damp and eaten, like a sponge cake that has been sat on.",
    "Fact check: worms can eat about half their body weight in a day. {team}'s bin is {drop} lower than before. The math is plausible.",
    "Sports update: the bedding at {team} dropped {drop} since the last count. The worms are in the lead, the scraps are behind, and the crowd is quiet.",
    "At {team}, the room under the lid grew by {drop}. That might mean busy worms, or just bedding settling in. Either one is normal.",
    "Level report for {team}: bedding down {drop}. If the pile keeps shrinking, the worms may be ready for another meal.",
    "The bedding at {team} has gone down {drop}. Worms and microbes break food into smaller and smaller bits, so a pile always looks smaller tomorrow.",
    "Sinking feeling? Not at {team}. The surface sits {drop} lower, which is what a working bin looks like.",
    "{team}'s bin has {drop} more breathing room today. The worm historians say the pile used to be taller. Nobody has the heart to argue.",
    "The measuring laser at {team} had a longer trip today: {drop} more to the bedding. Worms are turning yesterday's lunch into tomorrow's soil.",
    "Low tide at {team}: the surface slid down {drop}. Compost is the only place where shrinking means success.");
  E.sink.brief.push("The surface went down {drop}: busy worms or settling.", "Headroom grew by {drop}.", "The pile at {team} shrank {drop}: castings are coming.",
    "Bedding settled {drop} lower than last time.", "The worms are working: {drop} lower.", "Another {drop} of space opened under the lid.");

  E.warmhand.head.push("{team}'s Probe Felt a Warm Touch", "Brief Heat Blip at {team}", "{team}: {peak} for a Moment", "Spike Alert at {team}",
    "Toasty Probe at {team}", "A Warm Moment at {team}", "{team} Reads {peak}, Briefly", "Thermometer Shake-Up at {team}",
    "Handshake at {team}?", "{team}'s Probe Got Held", "{team}: One Warm Minute", "Probe Mystery at {team}");
  E.warmhand.story.push(
    "At {team}, the soil probe read {peak}[ at {when}] on a day that averaged {usual}. Real bedding cannot warm that fast, so our money is on a warm hand.",
    "Forecast for {team}: a sudden bump to {peak}[ at {when}], then right back to normal. Local warm front goes by the name of a person.",
    "Soil moves slowly: the deep bedding at {team} holds about {usual} all day. A jump to {peak} points to a probe pulled out, or held, and not a bin that changed.",
    "{team}'s thermometer posted {peak}[ at {when}] against a usual {usual}. Science fact: a person's hand is about 33 C on the outside, which makes a probe feel important.",
    "Probe report from {team}: {peak}, just for a moment, when {usual} is typical. Whoever it was, the worms have asked for a warning next time.",
    "A momentary {peak} was recorded at {team}[ at {when}]. It faded as fast as it came. Hands, sunlight and curiosity all do this to a probe.",
    "Quote from a {team} worm: \"One minute it is {usual}, the next it is {peak}, and then back. Somebody is playing with the thermometer.\"",
    "Spike log: {peak}[ at {when}] for {team}. The rest of the day stayed near {usual}. A quick spike is almost always a visit, not a weather event.",
    "Data detective note: {team}'s soil probe leapt to {peak}, then dropped. Real compost warms over hours, not seconds. This was somebody checking things out.",
    "The probe at {team} saw {peak}[ at {when}], well above its day's {usual}. Good news: that is all it was, a spike, and the worms never felt it.",
    "Lab note from {team}: one warm reading, {peak}, then back to {usual}. Probes read best when buried and left alone, so we call this a polite interruption.",
    "A short climb to {peak}[ around {when}] at {team} had our desk checking for fever. The worms are fine. The probe is simply well loved.");
  E.warmhand.brief.push("A blip to {peak}[ at {when}]: probably a visit to the probe.", "The probe read {peak} for a moment, a usual day being {usual}.", "A short warm spike ({peak}): somebody was curious.",
    "One warm reading, {peak}, then back to normal.", "The thermometer got attention[ at {when}]: {peak}.", "Warm spike of {peak} logged. Worms unbothered.");

  E.soak.head.push("{team} Is Up {up} Wetter", "Rain Check at {team}", "Dampness Climbs at {team}", "{team} Hits {now}",
    "Water Level Up at {team}", "{team}: Sponge Mode", "Splash Report from {team}", "{team} Drinks Deep",
    "More Moisture at {team}", "{team}: Wetter Week", "The Bedding at {team} Is Damper", "{team} Takes a Sip");
  E.soak.story.push(
    "Moisture at {team} went from {was} to {now}, up {up}. Worms breathe through their skin, which has to be damp to work, so a little more water is welcome.",
    "Water report: {team} reads {now}, {up} more than the {was} before. Bedding should feel like a wrung-out sponge. A squeeze test will tell the rest.",
    "The moisture probe at {team} climbed {up}, to {now}. Sometimes that is a spray bottle, and sometimes the probe settling into the bedding. Either way, damp is where worms live.",
    "Forecast for {team}: damp, with a {up} rise in moisture ({was} to {now}). Winds light. Worms in a good mood.",
    "Quote from a {team} worm: \"Last time it was {was}. Now it is {now}. I am not saying it is a spa, but I am not saying it is not.\"",
    "{team}'s bedding is {up} wetter than last time. Food releases water as it breaks down, so a busy bin often gets damper by itself.",
    "Science fact: worms are about 80 percent water, so damp bedding is basically their natural habitat. {team} has gone from {was} to {now}.",
    "Moisture at {team}: {was} then, {now} now. If it feels like a puddle, add dry bedding. If it feels like a sponge, leave it be.",
    "Up {up}! {team}'s probe is reading {now}. This is a fine place to be, as long as it does not go much higher. Soggy bins can run short of air.",
    "The bedding at {team} drank in {up} more moisture than last time: {now}. That is the difference between toast and a damp towel, in worm terms.",
    "Rainy-day report from {team}: moisture rose from {was} to {now}. Nobody has seen any actual rain in the bin, which is how we like it.",
    "Wetter, said the probe at {team}: {now}, up {up}. The worms are not complaining, but then again, they never do.");
  E.soak.brief.push("Moisture rose {up}, to {now}.", "Damper than before: {was} then, {now} now.", "Water went up {up}: sponge mode.",
    "The bedding is wetter at {now}.", "The probe says {now}, up from {was}.", "Up {up} in moisture: worms approve.");

  E.dryout.head.push("{team} Dries {down} Down", "Dry Spell at {team}", "{team}: Spray Bottle Wanted", "Moisture Dips at {team}",
    "{team} Is a Little Thirsty", "Drier at {team}: {now}", "{team}: Wrung Out", "The Bedding at {team} Is Drier",
    "A Dry Day at {team}", "{team} Could Use a Drink", "Water Level Down at {team}", "{team}: Crumbs Alert");
  E.dryout.story.push(
    "Moisture at {team} fell from {was} to {now}, down {down}. A worm's skin needs to stay damp to let air in, so this is the time to check the bedding.",
    "Drought watch at {team}: {now} today, {was} before. The remedy is a spray bottle and a gentle hand.",
    "{team}'s bedding lost {down} of moisture. Quick test: squeeze a handful. A few drops means just right. Crumbly means a drink is due.",
    "Quote from a {team} worm: \"It used to be {was}. Now it is {now}. I feel crispy, and I do not enjoy that word.\"",
    "Forecast for {team}: dry, with moisture down {down} to {now}. A light mist is expected from somebody kind.",
    "Science fact: worms cannot drink the way we do, they take in moisture through their skin. {team}'s bin dropped from {was} to {now}, so the skin has less to work with.",
    "The probe at {team} reports {down} less moisture than last time. Bedding dries as warm air moves through it, and also when the worms use it up.",
    "Drier by {down}: {team} reads {now}. The fix is easy and cheap: a few spritzes, a gentle stir, and a lid.",
    "Level report: {team} went from {was} to {now}. Not an emergency. The worms just want to know if anyone is bringing water.",
    "Moisture is slipping at {team}: down {down}, to {now}. A little at a time is best. Soaking it in one go leaves a puddle at the bottom.",
    "The bedding at {team} is {down} drier. Many probes read low when they sit in a dry pocket, so poke around before you panic.",
    "A drier day at {team}: {was} slid to {now}. Worms thrive in bedding like a wrung-out sponge, and this one is wringing a bit more.");
  E.dryout.brief.push("Moisture fell {down}, to {now}.", "A drier day: {was} slid to {now}.", "The bedding is {down} less damp: time for a mist?",
    "Down {down} in moisture: check with a finger.", "The probe says {now}, down from {was}.", "A little thirsty: {down} drier.");

  E.compost.head.push("{team}'s Soil Is {by} Warmer", "Microbes at Work in {team}", "{team}: Heat from Below", "The Bin Has a Furnace at {team}",
    "{team} Runs {by} Over Its Air", "Cozy Underground at {team}", "Small Heater, Big Worms at {team}", "Warm Beds at {team}",
    "{team}: Compost Heat Detected", "Microbe Party at {team}", "{team}'s Bin Is a Little Radiator", "Who Is Heating {team}?");
  E.compost.story.push(
    "The soil at {team} is {soil} and the air above it {air}: a difference of {by}. That warmth comes from microbes, which give off heat while they eat. Nobody turned on a heater.",
    "Science fact from {team}: compost warms itself. Bacteria breaking down scraps release energy as heat, so the bedding sits {by} above its air.",
    "Temperature report, {team}: air {air}, soil {soil}. The extra {by} is the work of tiny living things, millions per spoonful, all working on lunch.",
    "Quote from a {team} worm: \"It is {by} warmer down here than up there. Do not tell the bacteria I said thank you.\"",
    "Compost is the only heater that runs on banana peels. {team}'s bedding sits at {soil} against {air} in the air above.",
    "At {team}, below is warmer than above: {soil} to {air}. Bigger compost piles get far hotter than this. A small bin makes a small, steady warmth.",
    "{team}'s probe has good news: the soil is {by} over its air. Worms like it about 15 to 25 C, and {soil} is right in the zone.",
    "Heating bill for {team}: zero. The bin keeps itself {by} above the air ({soil} versus {air}) with a free crew of microbes.",
    "The bedding at {team} is {soil} and the air {air}. Where the food is breaking down fastest, the temperature runs highest. That is how you can tell where the party is.",
    "A close look at {team}: soil {soil}, air {air}, a gap of {by}. Warmer soil means the microbes are busy, and busy microbes mean better food for the worms.",
    "Good morning from the underground! {team}'s bedding wakes up {by} warmer than the air. Compost, the original thermostat.",
    "In the contest between the bedding and the air at {team}, the bedding wins by {by}. Final score: {soil} to {air}.");
  E.compost.brief.push("The bedding sits {by} over its air: microbes at work.", "Soil {soil}, air {air}: free heat from the compost.", "A small warm spot: {by} above the air.",
    "Heat from below: {by} warmer in the soil.", "The microbes are keeping it cozy ({soil} below, {air} above).", "Soil beats air by {by} today.");

  E.pressure.head.push("{team} Reads the Sky: {dir} {by}", "Barometer Moves {dir} at {team}", "{team}'s Barometer Has News", "{kind} Outlook from {team}",
    "Pressure Watch at {team}", "{team}: {by} {dir} on the Barometer", "Weather Desk Reports from {team}", "{team} Sniffs the Weather",
    "{team}'s Sensor Predicts {kind}", "Air Pressure News at {team}", "The Sky Shifts, Says {team}", "{team}: {p} and Moving");
  E.pressure.story.push(
    "The air sensor at {team} says pressure is {dir} {by}, now {p}. Weather forecasters watch this number first: a big move usually means a different kind of day is coming.",
    "Forecast voice, {team}: pressure {dir} {by} to {p}, so the outlook is {kind}. Please check the real sky and report back.",
    "Barometer report from {team}: {p}, a move of {by} {dir} since last time. Air is a heavy thing, a column of it above every bin.",
    "Science fact from {team}: air weighs about a kilogram per square centimeter at sea level, and that weight shifts with the weather. Today it went {dir} {by}.",
    "Quote from a {team} worm: \"My skin says {kind}. My skin also says it is {by} {dir}. I do not know what skin knows.\"",
    "Pressure at {team} moved {dir} by {by}, to {p}. High pressure often means calm and clear. Low pressure often brings clouds, wind and rain.",
    "{team} is running a one-bin weather station. Today's headline: air pressure {dir} {by}. Expect {kind} weather, give or take.",
    "The air above {team}'s bedding is {by} {dir} on pressure, at {p}. Barometers like this one have been predicting weather for centuries.",
    "Numbers watch: {p} at {team}, moved {dir} {by}. If the next few days look {kind}, give the bin credit.",
    "A change in the air: {team}'s sensor logged pressure {dir} {by}. It is a small shift for a worm and a big one for a forecaster.",
    "Weather desk to {team}: you say {dir} {by}, we say {kind}. Worms say nothing, but they are listening with their whole bodies.",
    "From the air sensor at {team}: pressure {p}, {dir} {by}. That is the kind of number that makes a forecaster sit up and a worm shrug.");
  E.pressure.brief.push("Pressure moved {dir} {by}, to {p}.", "The air got {by} {dir} in pressure: {kind} outlook.", "Barometer {dir} {by}: keep an eye on the sky.",
    "Air pressure shifted {dir} {by} ({p} now).", "{kind} weather hinted by a {by} move {dir}.", "The weather is changing, says the air sensor: {dir} {by}.");

  D.cooler.push("The building cooled {by}, and {bins} of {of} bins went along. Worms like cool: it slows them down and saves their energy.",
    "Cooler day: {bins} bins dropped {by} on average. Nobody is freezing. Think of a lightweight jacket for a worm.",
    "Weather desk: a {by} slide in the bins, {bins} of {of} reporting. A very small step toward the cool end of comfortable.",
    "Forecast voice: temperatures down {by} across the bins, with {bins} of {of} sensors agreeing. Cool spots near windows.",
    "{bins} of {of} bins are {by} cooler than yesterday. Compost bacteria slow down in the cool, and the worms follow their lead.",
    "Science fact: worms are cold-blooded, so they take the temperature of the room. Today the room dropped {by}.",
    "The bins are {by} cooler on average. Worms are happiest between 15 and 25 C, and everybody is still in the zone.",
    "A cool breeze of news: {bins} of {of} bins report a {by} dip. The worms slow down, and the scraps last a little longer.");
  D.warmer.push("The building warmed {by}, with {bins} of {of} bins in on it. A cozy trend for worms that like it mild.",
    "Warmer day: {bins} bins gained {by} on average. Nobody is sweating, but the worms do wiggle a bit faster.",
    "Weather desk: a {by} climb in the bins, {bins} of {of} reporting. A tiny step, but a step.",
    "Forecast voice: temperatures up {by} across the bins, with {bins} of {of} sensors agreeing. A little extra sunshine inside.",
    "{bins} of {of} bins are {by} warmer than yesterday. Warm bins eat a bit faster, so check the food supply.",
    "Science fact: worms take the temperature of the room. Today the room went up {by}, so expect slightly livelier worms.",
    "The bins are {by} warmer on average. Worms are happy anywhere between 15 and 25 C, and everybody still is.",
    "A warm bit of news: {bins} of {of} bins climbed {by}. The scraps will be gone a little sooner.");
  D.wetter.push("Weather desk: moisture up {by} in {bins} of {of} bins. Sponge conditions, with a fair chance of happy worms.",
    "Forecast voice: damp across the school, {by} higher on average. {bins} bins report, and none of them brought an umbrella.",
    "{bins} of {of} bins got wetter, {by} on average. A damp bin breathes well, but check the bottom for puddles.",
    "Moisture rising in {bins} bins ({by} on average). Either a lot of watering, or a lot of probes settling in. The worms will not say.",
    "Science fact: a worm's skin works only when wet, so a wetter day is a good day to be a worm. Moisture is up {by} in {bins} of {of} bins.",
    "The probes agree: {bins} of {of} bins are damper by {by}. Time to look for soggy corners.",
    "A damp trend: {bins} bins gained {by} in moisture. Food releases water as it breaks down, so busy bins get wetter on their own.",
    "School-wide dampness: up {by} in {bins} bins. Dry bedding or a lid left ajar will fix the soggy ones.");
  D.drier.push("Weather desk: moisture down {by} in {bins} of {of} bins. Dry spell, with a high chance of spray bottles.",
    "Forecast voice: drier across the school, {by} lower on average. {bins} bins report. Mist is expected from the northeast corner of the room.",
    "{bins} of {of} bins got drier, {by} on average. A worm's skin needs damp to breathe, so check the bedding by hand.",
    "Moisture dipping in {bins} bins ({by} on average). Warm rooms and open lids dry out bedding quickly.",
    "Science fact: worms lose water through their skin all day long, which is why bins need to stay damp. Moisture is down {by} in {bins} of {of} bins.",
    "The probes agree: {bins} of {of} bins are drier by {by}. A gentle spritz goes a long way.",
    "A dry trend: {bins} bins lost {by} in moisture. Squeeze a handful of bedding. A few drops means it is fine.",
    "School-wide dryness: down {by} in {bins} bins. Less sloshing, more spritzing.");
  D.pressureUp.push("Barometers up {by}: the sky is clearing, the forecasters are smiling, and the worms keep their own counsel.",
    "Forecast voice: pressure rises {by} across the bins. High pressure usually means calm, clear weather.",
    "Science fact: rising pressure usually means air is sinking and clearing the clouds. The bins' barometers went up {by}.",
    "Air pressure climbed {by} on every barometer. Good day for a walk, in worm opinion.",
    "High-pressure update: {by} up since yesterday. Fair weather ahead, if the bins are right.",
    "Weather desk: the bins' air sensors agree. Pressure rose {by}, and it should be a fair day out there.",
    "The air got heavier by {by}. Heavy air tends to push the clouds out of the way.",
    "Barometers climbed {by}. Our advice: sunglasses, just in case.");
  D.pressureDown.push("Barometers down {by}: clouds may be on their way, and the worms know it.",
    "Forecast voice: pressure falls {by} across the bins. Low pressure often brings clouds, wind and rain.",
    "Science fact: falling pressure often means a storm is nearing. The bins' barometers went down {by}.",
    "Air pressure dropped {by} on every barometer. Keep an umbrella handy.",
    "Low-pressure update: {by} down since yesterday. Unsettled weather ahead, if the bins are right.",
    "Weather desk: the bins' air sensors agree. Pressure fell {by}, and the sky may change its mind.",
    "The air got lighter by {by}. Light air lets the clouds move in.",
    "Barometers sank {by}. Our advice: check the forecast before you leave.");
  D.coldest.push("The coldest moment so far today came around {when}, per the middle of {bins} bins. Early risers had the chilliest worms.",
    "Chill record for today: about {when}, from {bins} thermometers in the dirt. After that the building warmed up.",
    "Weather desk: the low point so far was {when}. The bins lag the room, so they cool down last and warm up last.",
    "Forecast voice: the lowest reading of the morning arrived near {when}, with {bins} bins reporting. Warming trend after that.",
    "Science fact: soil changes temperature slowly, so the coldest bedding comes a bit after the coldest air. Today's low in {bins} bins was near {when}.",
    "The bins' thermometers agree: {when} was the chilliest minute so far today. Everything has been uphill from there.",
    "Lowest point of the day so far: around {when}. Worms at that hour were not up for conversation.",
    "Cold-spot clock: {when}, according to {bins} bins. A very mild cold, but it counts.");
})((typeof window !== "undefined" ? window : globalThis).News);
