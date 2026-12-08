/* Newsroom copy: THE PAPERS (one per class, a steady choice: news/engine.js paperFor), the bin-level
   lines (a silent bin, the all-quiet line, breaking news), the superlatives and the World Worm.
   A paper's theme names its look in news/page.css: masthead type, colours, ornaments. */
(function (N) {
  var C = N.copy;
  C.papers = [
    { name: 'The Daily Worm', theme: 'classic', tag: 'All the News That\'s Fit to Compost', motto: 'Est. in a Bin' },
    { name: 'The Weekly Wiggler', theme: 'tabloid', tag: 'Wriggling Out the Truth Since Tuesday', motto: 'Price: One Banana Peel' },
    { name: 'The Castings Chronicle', theme: 'broadsheet', tag: 'Recording Every Last Dropping', motto: 'Vol. CCCLXV, No. 1' },
    { name: 'The Burrow Bugle', theme: 'bugle', tag: 'Sounding the Alarm From Below', motto: 'Toot Toot!' },
    { name: 'The Compost Courier', theme: 'courier', tag: 'Rotten News, Delivered Fresh', motto: 'Always On the Heap' },
    { name: 'The Tunnel Times', theme: 'times', tag: 'Digging Deeper Than Anyone Else', motto: 'Underground Since Forever' },
    { name: 'The Humus Herald', theme: 'herald', tag: 'Hear Ye, Hear Ye, Ye Worms', motto: 'By Royal Decree of the Bin' },
    { name: 'The Soil Sentinel', theme: 'sentinel', tag: 'Watching the Dirt So You Don\'t Have To', motto: 'Ever Vigilant, Ever Damp' },
    { name: 'The Wriggle Register', theme: 'register', tag: 'Every Wiggle Counted', motto: 'Official Records of the Bin' },
    { name: 'The Vermicompost Voice', theme: 'voice', tag: 'Speaking Up for the Spineless', motto: 'Worms Have Opinions Too' },
    { name: 'The Dirt Dispatch', theme: 'dispatch', tag: 'Hot Off the Compost Press', motto: 'Breaking Ground Daily' },
    { name: 'The Mudslinger', theme: 'mudslinger', tag: 'We Dish the Dirt', motto: 'Fearless. Spineless. Proud.' },
    { name: 'The Bedding Bulletin', theme: 'bulletin', tag: 'Tucked In and Turned Over', motto: 'Fluffed Fresh Every Morning' },
    { name: 'The Clitellum Clarion', theme: 'clarion', tag: 'The Band That Brings the News', motto: 'Fit to Print, Fit to Hatch' },
    { name: 'The Segment Sun', theme: 'sun', tag: 'A Hundred and Fifty Segments of News', motto: 'Brightest Paper Underground' },
    { name: 'The Five Hearts Gazette', theme: 'gazette', tag: 'Five Hearts, One Mission', motto: 'Made With Love (Times Five)' },
    { name: 'The Wiggly Post', theme: 'post', tag: 'Posted From the Bottom of the Bin', motto: 'First Class (Worm Class)' },
    { name: 'The Underground Observer', theme: 'observer', tag: 'Seeing in the Dark Since Day One', motto: 'Eyes? Who Needs Eyes.' },
    { name: 'The Rotten Report', theme: 'report', tag: 'The Freshest News About Rot', motto: 'Smells Like Victory' },
    { name: 'The Earthworm Enquirer', theme: 'enquirer', tag: 'Asking the Questions Nobody Else Will Dig Into', motto: 'Shocking! Squirming! True!' }
  ];
  C.unclaimed = { name: 'The Unclaimed Clarion', theme: 'unclaimed', tag: 'News From the Bins Nobody Has Adopted (Yet)', motto: 'Free to a Good Class', art: ['stick', 'cave'] };
  C.world.paper = { name: 'The World Worm', theme: 'world', tag: 'Every Bin. Every Class. Every Wiggle.', motto: 'International Edition', art: ['neon', 'cartoon'] };
  /* each paper's picture styles (news/art.js): the first for its stories, the second for its comics
     and corners. Chosen to suit the paper: the tabloids get the gross-out stickers, the old-school
     papers stick figures or cave paintings, the flashy ones neon. */
  var ART = { classic: ['cartoon', 'stick'], tabloid: ['sticker', 'cartoon'], broadsheet: ['stick', 'cartoon'], bugle: ['cartoon', 'sticker'], courier: ['stick', 'neon'],
    times: ['stick', 'cave'], herald: ['cave', 'stick'], sentinel: ['neon', 'stick'], register: ['stick', 'cartoon'], voice: ['sticker', 'neon'], dispatch: ['cartoon', 'neon'],
    mudslinger: ['sticker', 'cave'], bulletin: ['cartoon', 'stick'], clarion: ['cave', 'cartoon'], sun: ['neon', 'sticker'], gazette: ['cartoon', 'sticker'],
    post: ['stick', 'cartoon'], observer: ['cave', 'neon'], report: ['sticker', 'stick'], enquirer: ['sticker', 'neon'] };
  C.papers.forEach(function (p) { p.art = p.art || ART[p.theme] || ['cartoon', 'stick']; });

  C.bin.silent = [
    "{team} has gone quiet: nothing heard for {ago}. Is the board plugged in? Is its screen on? A silent bin can't tell us how its worms are doing, so go and look.",
    "Where is {team}? Our reporters have had no word for {ago}. Locals report a faint wriggling sound and nothing else. Check the power and the Wi-Fi.",
    "{team} is off the air ({ago} and counting). Theories: a pulled plug, a flat battery, or the bin has achieved enlightenment and no longer needs us. Check the plug.",
    "No news from {team} for {ago}. That's news in itself. A board that stops reporting has usually lost power or Wi-Fi.",
    "{team}: radio silence for {ago}. The worms are probably fine. The board, though, needs a visit.",
    "Search party organised for {team}, silent for {ago}. First place to look: the power cable.",
    "{team} has been quiet for {ago}. Out of Wi-Fi range? Unplugged? Taken home for the weekend? Investigate!"
  ];
  C.bin.silentHead = ["{team} Goes Silent", "Search Party Sent for {team}", "{team}: Off the Air", "Missing Bin: {team}", "Where in the World Is {team}?", "{team} Not Answering Calls", "Silence From {team}"];
  C.bin.allQuiet = [
    "Meanwhile, {list}: all comfortable.", "Elsewhere in the bin, {list} behaved perfectly.", "Also: {list} all just right.", "In other news, {list}: nothing to worry about.",
    "The rest of the report ({list}) reads: fine.", "And {list}? Spot on.", "Quiet on the other fronts: {list} all normal."
  ];
  C.bin.nothingHead = ["All Quiet at {team}", "{team}: Nothing to Report", "{team} Keeps Calm and Composts On", "Peace and Quiet at {team}", "{team}: A Very Ordinary Day", "{team} Worms Enjoy a Quiet One", "Slow News Day at {team}"];
  C.bin.breaking = [
    "BREAKING: {headline}", "JUST IN: {headline}", "THIS JUST WRIGGLED IN: {headline}", "STOP THE PRESSES: {headline}", "NEWSFLASH: {headline}", "URGENT: {headline}", "ALERT: {headline}"
  ];

  /* superlatives: {team} {where} ("in the whole school", "in its class"...) {v} {of} (how many bins it beat) */
  C.supers = {
    warmest: ["{team} has the warmest bedding {where} ({v}).", "Toastiest worms {where}: {team} at {v}.", "If you're a cold worm, move to {team}: warmest {where} at {v}.", "{team} takes the crown for cosiness {where} ({v}).", "Hottest property {where}: {team}, {v}.", "{team}: warmest of {of} bins {where}.", "The tropics of the school: {team} ({v}), warmest {where}."],
    coolest: ["{team} has the coolest bedding {where} ({v}).", "Coolest customers {where}: {team} at {v}.", "{team} keeps it chill: coolest {where} ({v}).", "Need to cool off? {team} is the coolest {where}.", "{team}: coolest of {of} bins {where} ({v}).", "Ice, ice, wormy: {team} is coolest {where} ({v}).", "{team} wins the 'stay frosty' award {where}."],
    wettest: ["{team} is the wettest bin {where} ({v}).", "Soggiest bedding {where}: {team} at {v}.", "{team} holds the moisture record {where} ({v}).", "Worms who like a swim: head to {team}, wettest {where}.", "{team}: dampest of {of} bins {where}.", "{team} gets the 'bring a towel' award {where} ({v}).", "Splash zone: {team}, wettest {where}."],
    driest: ["{team} is the driest bin {where} ({v}).", "Most parched {where}: {team} at {v}.", "{team}: driest of {of} bins {where}.", "{team} gets the 'pass the water' award {where} ({v}).", "Desert champion {where}: {team} ({v}).", "{team} could use a drink: driest {where}.", "{team}: the crunchiest bedding {where} ({v})."],
    steadiest: ["{team} had the steadiest temperature {where} today (it only moved {v}).", "Rock-steady award {where}: {team}, just {v} of change all day.", "{team}: calmest bedding {where} (a {v} swing).", "Nothing rattles {team}: steadiest {where}.", "{team} wins 'Most Unflappable' {where}.", "{team}: the steadiest of {of} bins {where}.", "Zen master of the bins {where}: {team}."],
    wildest: ["{team} had the wildest temperature swing {where} ({v}).", "Rollercoaster award {where}: {team}, swinging {v} today.", "{team}: most dramatic bedding {where} ({v} of swing).", "Up, down, up again: {team} is the wildest {where}.", "{team} wins 'Most Exciting Thermometer' {where}.", "{team}: biggest swing of {of} bins {where} ({v}).", "Hold on tight at {team}: wildest temperatures {where}."],
    airwarm: ["{team} has the warmest air {where} ({v}).", "Balmiest bin {where}: {team} ({v}).", "{team}'s air is the warmest {where}.", "Sunniest spot {where}? {team} ({v}).", "{team}: warmest air of {of} {where}.", "{team} wins 'Best Weather' {where} ({v}).", "Warm air champion {where}: {team}."],
    humid: ["{team} has the most humid air {where} ({v}).", "Steamiest bin {where}: {team}.", "{team}: rainforest of the school ({v}).", "{team} wins 'Most Tropical' {where}.", "{team}: most humid of {of} {where}.", "Mistiest bin {where}: {team} ({v}).", "{team}: muggiest {where}."],
    fullest: ["{team} is the fullest bin {where} ({v} to the surface).", "Best-stocked bin {where}: {team}.", "{team}: most food on the menu {where}.", "{team} wins 'Fully Loaded' {where}.", "{team}: fullest of {of} bins {where}.", "All-you-can-eat buffet {where}: {team}.", "{team}: the brim-filler {where}."],
    emptiest: ["{team}'s worms have eaten the most {where}: its surface is the lowest ({v}).", "Hungriest worms {where}: {team}.", "{team} wins 'Clean Plate Club' {where}.", "{team}: emptiest bin {where}. Time for a feed!", "{team}: deepest surface of {of} {where} ({v}).", "Biggest appetites {where}: {team}.", "{team}'s worms are the eating champions {where}."],
    chatty: ["{team} sent the most readings {where} today ({v}).", "Chattiest bin {where}: {team}.", "{team} never stops talking: most readings {where}.", "{team} wins 'Most Reliable Reporter' {where}.", "{team}: most readings of {of} bins {where}.", "Top correspondent {where}: {team} ({v} readings).", "{team}: the busiest board {where}."],
    signal: ["{team} has the strongest Wi-Fi {where} ({v} dBm).", "Best connected {where}: {team}.", "{team} wins 'Full Bars' {where}.", "{team}: strongest signal of {of} {where}.", "{team} can hear the Burrow loud and clear {where}.", "Wi-Fi champion {where}: {team} ({v} dBm).", "{team}: never drops a call {where}."],
    moiststeady: ["{team} kept the steadiest moisture {where} today.", "Moisture master {where}: {team}.", "{team}: not a drop out of place {where}.", "{team} wins 'Perfect Pour' {where}.", "{team}: steadiest moisture of {of} {where}.", "Balanced bedding champion {where}: {team}.", "{team}: as steady as a sponge {where}."]
  };

  /* "Needs a hand": worms have no hands (but five pairs of hearts) */
  C.world.hand = ["Needs a Hand (Worms Don't Have Any)", "Hands Wanted: Worms Have None", "Lend a Hand to a Handless Friend", "Five Hearts, Zero Hands: Help Wanted", "Give These Worms a Hand (They'll Give You Their Hearts)", "Handy Helpers Needed", "SOS: Spineless and Handless"];
  C.world.good = ["Top of the Heap", "Star Bins of the Day", "The Golden Castings Awards", "Worms of Distinction", "Hall of Fame", "Wriggling to Glory", "Best in Show"];
  C.world.intro = [
    "The World Worm brings you the biggest stories from every bin in the school: the stars, the strugglers, and the downright strange.",
    "From every class and every corner of the school, today's most remarkable bins.",
    "Your daily round-up of the whole worm world. Some bins are thriving. Some need you. All of them are interesting.",
    "Good news, bad news, and news that is frankly just odd: every class, one paper.",
    "Today's top stories from the global (well, school-wide) worm community.",
    "The worm world never sleeps (actually it sleeps a lot, in the cold). Here is what happened today.",
    "Every bin has a story. These are today's best."
  ];
})((typeof window !== "undefined" ? window : globalThis).News);
