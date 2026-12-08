/* Newsroom copy: QUIRKS. A bin that wins no superlative still gets one true thing that is unique to
   it in its class (news/engine.js superlatives: a quirk only when nothing better is true).
   Tokens: {team} {v} {where}. */
(function (N) {
  var S = N.copy.supers;
  S.uptime = ["{team}'s board has run the longest without a restart {where} ({v}). Marathon champion.", "Longest-running board {where}: {team}, up for {v}.", "{team} has not blinked in {v}: the steadiest board {where}.",
    "Endurance award {where}: {team}, running for {v} straight.", "{team}: up {v} without a break, longer than any other {where}.", "Never sleeps: {team}'s board, {v} and counting.", "{team} wins 'Still Going' {where} ({v})."];
  S.namelong = ["{team} has the longest team name {where}. Every letter earned.", "Most letters {where}: {team}. The sign-writer sends their regards.", "{team}: the name with the most to say {where}.",
    "{team} wins 'Longest Name' {where}. Try saying it five times fast.", "Grandest name {where}: {team}.", "{team}: a name as long as a worm (stretched).", "Name of the day {where}: {team}, the longest one."];
  S.nameshort = ["{team} has the shortest team name {where}. Short, sweet, wriggly.", "Fewest letters {where}: {team}. Efficient.", "{team} wins 'Snappiest Name' {where}.",
    "{team}: short name, big appetite.", "Shortest name {where}: {team}. Easy to shout across the room.", "{team}: the most compact name {where}.", "{team}: brevity champions {where}."];
  S.binhigh = ["{team} has the highest bin number {where} ({v}). Top of the list!", "Highest number {where}: bin {v}, home of {team}.", "{team} (bin {v}) brings up the rear, alphabetically speaking. Numerically, too.",
    "Bin {v}: the biggest number {where}. {team} approves.", "{team} wins 'Biggest Number' {where} (bin {v}).", "Last but never least: {team}, bin {v}.", "{team}: bin {v}, the highest {where}."];
  S.binlow = ["{team} has the lowest bin number {where} ({v}). First in line!", "Lowest number {where}: bin {v}, home of {team}.", "{team} (bin {v}) leads the roll call {where}.",
    "Bin {v}: number one-ish {where}. {team} is proud.", "{team} wins 'First on the List' {where} (bin {v}).", "Front of the queue: {team}, bin {v}.", "{team}: bin {v}, the lowest {where}."];
  S.probes2 = ["{team} is the only bin {where} with two soil thermometers. Double the data!", "Twice the probes, twice the science: {team}, the only one {where}.", "{team} measures its soil in two places, the only bin {where} that does.",
    "{team}: the only two-probe bin {where}. Scientists love a second opinion.", "Double-checked: {team} has two soil probes, unique {where}.", "{team} wins 'Most Thermometers' {where}.", "{team}: two probes, one bin, zero excuses."];
  S.signalweak = ["{team}'s Wi-Fi is the most adventurous {where} ({v} dBm): it reaches the Burrow from the farthest away.", "{team} wins 'Longest Reach' {where}: its signal travels the farthest ({v} dBm).", "Brave little radio: {team}, connecting from the edge of range ({v} dBm).",
    "{team}'s board shouts the loudest to be heard ({v} dBm), the farthest-reaching {where}.", "{team}: weakest signal {where}, strongest determination ({v} dBm).", "{team} is the explorer of the class, Wi-Fi-wise ({v} dBm).", "{team}: still connected at {v} dBm. Impressive."];
})((typeof window !== "undefined" ? window : globalThis).News);
