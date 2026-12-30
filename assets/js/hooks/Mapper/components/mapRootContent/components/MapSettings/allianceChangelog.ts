// Alliance Map — "What's new" list, shown in Map settings → What's new.
// Plain-words list of everything the Alliance Map adds or changes compared to normal Wanderer,
// for corp/alliance mates to read. Newest first. To add an entry: put a new line at the top of
// the right day (or a new day at the top) — the tab builds itself from this list.

export type AllianceChange = { title: string; text: string };
export type AllianceChangeDay = { date: string; changes: AllianceChange[] };

export const ALLIANCE_CHANGELOG: AllianceChangeDay[] = [
  {
    date: '30 Dec 2026',
    changes: [
      {
        title: 'Import map: "Replace what is on this map"',
        text: 'Map settings, Import/Export has two new tick boxes for "Import map". With "Replace what is on this map" ticked, the map becomes the same as the file: systems, connections and signatures that are not in the file are removed, and a system that stays takes the place, name, labels, tag, status and lock of the file. A Home and its Home Name stay. Only what differs is touched, so a connection that is the same keeps its bubble and flag. With "Leave out systems with no connection (except locked systems)" ticked (it is from the start), loose systems of the file are not put on the map. Also: an import no longer opens the "Select signature to link" window, and when it is done a green line in the tab says what it did.',
      },
      {
        title: 'A box tells you when Ariadne has been updated',
        text: 'A map left open keeps running the version it was opened with until you refresh the page. Now, when the server has a newer version (for example after an update and a restart), an orange box appears on the top bar, just right of the "Sounds" button: "Ariadne has been updated. Refresh this page (F5) to get the new version." Click "Refresh now" when it suits you. The map checks every 2 minutes, and when you come back to its tab. It never refreshes by itself.',
      },
    ],
  },
  {
    date: '29 Dec 2026',
    changes: [
      {
        title: 'Map settings: the two trial tick boxes have a block of their own',
        text: '"Lighter movement on wormhole map (trial)" and "Move region map as a picture (trial)" are now together at the bottom of Map settings, Appearance, under "Lighter on your computer (trial)". Hold the mouse on one to read what it does and when to leave it ticked. Both are ticked from the start.',
      },
      {
        title: 'Region maps: a shorter pause when the region changes, and less work while it zooms',
        text: 'When you click a neighbour system and the region map changes region, the new region is now drawn once and then moved as a picture while it zooms out, and the old region is drawn again only once while it zooms in. The pause in between is shorter. The picture looks slightly soft while it moves and is sharp when it stops. This only applies while "Move region map as a picture (trial)" is ticked in Map settings, Appearance, "Region map".',
      },
      {
        title: 'Connection lifetime: a mistaken change can be undone properly',
        text: 'In the right-click menu of a wormhole connection, clicking the lifetime that is already highlighted no longer takes the lifetime off. If you change a lifetime by mistake, click "Undo" on the wormhole map (or click the earlier lifetime again): the earlier lifetime comes back with its old countdown, not a fresh one.',
      },
    ],
  },
  {
    date: '28 Dec 2026',
    changes: [
      {
        title: 'Routes: "Clear route" in the right-click menu',
        text: 'While a route is shown, the right-click menu of a system on both maps has a "Clear route" row, under the other route rows. It does the same as the clear button on the route list.',
      },
      {
        title: 'Routes: the two ends of a route can no longer be avoided',
        text: '"Avoid system (this route only)" is no longer offered on the system the route goes to, or on the system the route\'s character is in.',
      },
    ],
  },
  {
    date: '27 Dec 2026',
    changes: [
      {
        title: 'A little less memory in every tab',
        text: 'Ariadne now takes about 7 MB less memory in each browser tab it is open in. Nothing on the map changes.',
      },
      {
        title: 'No more blue highlight when you drag across the top bar or buttons',
        text: 'Pressing the mouse and dragging across the top bar, the portraits, buttons or tick box words no longer highlights their words in blue. A green "T" on a portrait used to look white while it was highlighted. Text in typing boxes can still be highlighted and copied.',
      },
      {
        title: '"Looking for": every connection of the Home is counted',
        text: 'The Home\'s connections that are not one of its statics (a wandering wormhole, or another system\'s static into the Home) used to be left out, with everything behind them. They are now in the window as a third picture, "Other connections from Home", and their statics nobody has scanned are dashed systems on the map like the rest. The "Best to roll" lines are still about the Home\'s statics only. When the Home has two connections that could be the same static, each has a "?" on it: right-click it to say which one is the static.',
      },
      {
        title: '"Looking for": a "Reset" button, and the Home is remembered',
        text: 'The "Reset" button on the top line of the window puts Class, With a static to, Effect and Shattered back to "Don\'t care" (the Home stays). On a map with more than one Home the window now opens on the Home you picked last time, remembered by your browser. The small menu of a "?" now closes when you click anywhere else.',
      },
    ],
  },
  {
    date: '26 Dec 2026',
    changes: [
      {
        title: 'Region maps: a shorter pause when the region changes',
        text: 'When a click takes you to another region map (a half system, or a system of the next region), the map zooms in, changes region and zooms out. The short stop in the middle is now shorter: the bends of the gate lines are worked out faster, and a region you have already looked at since you opened the page is not worked out again. The lines look exactly the same.',
      },
      {
        title: 'Blips: lighter on your computer',
        text: 'A blip (hold Shift and click a system) now shows a still purple frame round the system straight away, on the wormhole map and on the region maps, instead of a purple splash that grew and shrank. The number, the name and the fade at the end are the same. In our test the processor use of the map tab with 5 blips down a chain went from about 45% to about 27%.',
      },
      {
        title: 'Wormhole map: a rally is lighter on your computer',
        text: 'The green stripes in a rallied system now stand still, and the shrinking rings are now three still green circles, drawn under the systems, the connection lines and their labels. In our test the processor use of the map tab with a rally shown went from about 16% to about 3%.',
      },
      {
        title: 'Wormhole map: a rally shows the comms name',
        text: 'The label of a rally on the wormhole map and the "Rally Point" panel at the bottom left now show the comms name of the person who set it, instead of the name of their main character. Someone with no comms name is still shown by their main character.',
      },
      {
        title: 'Assets: the "Reading from EVE" text stands still',
        text: 'The red text that shows while your assets are read from EVE no longer fades in and out. It is red while reading and goes when the reading is done.',
      },
      {
        title: 'Live Kills Radar: lighter on your computer',
        text: 'The red rings of a new kill on a region map now come in steps: six rings appear one after the other from the inside outward, then go one after the other the same way. It lasts about 9 seconds for each system. The rings used to glide outward for about 19 seconds, and that made your computer draw the region map again 60 times a second. In our test the processor use of the map tab while the rings show went from about 40 to 45% to about 5 to 7%.',
      },
      {
        title: 'Region maps: a ping or rally is lighter on your computer',
        text: 'The green stripes in a pinged system now stand still, and the shrinking rings are now three still green circles, drawn under the gate lines and the systems. While a ping or rally was shown, the moving stripes and rings made your computer draw the region map again 60 times a second. In our test the processor use of the map tab went from about 31% to about 3 to 4% with a rally shown.',
      },
      {
        title: 'Pings and rallies show the comms name',
        text: 'The label of a ping or rally and the Pings list now show the comms name of the person who set it, instead of the name of their main character. Someone with no comms name is still shown by their main character.',
      },
    ],
  },
  {
    date: '24 Dec 2026',
    changes: [
      {
        title: 'Region maps: lighter on your computer while nothing moves',
        text: 'An open region map made your computer draw it again 60 times a second, even when nothing on it changed. Now it is only drawn again when something changes. It looks the same as before.',
      },
    ],
  },
  {
    date: '23 Dec 2026',
    changes: [
      {
        title: 'Wormhole map: dragging is lighter on your computer (trial)',
        text: 'Dragging the wormhole map used about half the processor time it did before in our test. Systems also no longer come in empty when you drag the map fast. It is a trial: if the wormhole map ever looks wrong while it moves, untick "Lighter movement on wormhole map (trial)" in Map settings, Appearance, under the heading "Map", and it moves the old way.',
      },
      {
        title: 'Changing between the two maps is lighter on your computer',
        text: 'Going from a region map to the wormhole map (click a half system) makes your computer work much less while it zooms in. It looks the same as before.',
      },
    ],
  },
  {
    date: '22 Dec 2026',
    changes: [
      {
        title: '"Looking for": find the type of system you want',
        text: 'New button "Looking for" in the top row of the wormhole map, right of "Reset zoom". Say what type of system you are looking for (a class, a static to high-sec, an effect, shattered) and it tells you which static of the Home to roll and the chance for each roll. While its window is open, or folded with the small arrow, every static nobody has scanned yet is drawn on the map as a dashed system, with the chance that what you are looking for is behind it. Hold the mouse over a dashed system to see how likely each type of static is. A system that is already found does not end the search: the chances only count the systems not scanned yet. With nothing chosen, every dashed system shows that list all the time. "Share this search" puts your search in the list "Shared searches" for everyone on the map: one per person, nobody replaces yours. The "Looking for" button has a green outline while a search is shared.',
      },
      {
        title: 'Wormhole map: chains take less room',
        text: 'A new system added by a jump now lands one snap step closer to the system you came from (map layout "Straight-line chains"). Systems already on the map do not move.',
      },
      {
        title: 'Add system: a clearer message',
        text: 'In the "Add system" window, typing one character no longer says "Not found any system...". It now says "Type at least 2 letters or numbers".',
      },
    ],
  },
  {
    date: '21 Dec 2026',
    changes: [
      {
        title: 'Region maps: dragging is lighter on your computer (trial)',
        text: 'While you drag a region map, your browser now moves a finished picture of the map and draws it fresh when you stop. In our test a drag used about half the processor time it did before. It is a trial: if a region map ever looks wrong while it moves, untick "Move region map as a picture (trial)" in Map settings, Appearance, under the heading "Region map", and it moves the old way.',
      },
      {
        title: 'Trade hub jumps show low-sec and null-sec',
        text: 'On the wormhole map, the trade hub line on a k-space system now also says how many of the jumps go through low-sec or null-sec, like "Jita 8J 1LS". A line with only the jumps, like "Jita 3J", is high-sec all the way. The rollover gives the same for each hub in words. When the line is too long for the system, only the hub name is shortened, never the numbers.',
      },
      {
        title: 'Wormhole map: no edit window by accident',
        text: 'A right-click on a system followed quickly by a left-click no longer opens the edit system window. Two fast left-clicks still open it.',
      },
      {
        title: 'Region maps: lighter to drag, glide and zoom',
        text: 'Moving a region map (dragging it, the glides and the zoom) makes your computer work less than before. The map looks and moves the same.',
      },
      {
        title: 'Follow character: the orange outline stays where you arrived',
        text: 'On a region map, with "Follow character" ticked and "Centre on me" on, the thin orange outline moved along with your character on every jump. Now only the Follow character crosshair moves with your character. The orange outline stays on the system where you arrived in the region, or on the system you picked.',
      },
      {
        title: 'Region maps: "Delete wormhole connection"',
        text: 'On a region map, right-click a half system (the small system beside a system that shows a wormhole connection) and choose "Delete wormhole connection", the red row at the end of the menu. The connection is deleted for everyone, without going to the wormhole map. A system that is left with no connection is taken off the wormhole map too, unless it is locked or a Home. Handy for a false connection after a filament or a jump to a cyno.',
      },
      {
        title: 'Blips show the comms name',
        text: 'A blip (hold Shift and click a system, on the wormhole map or a region map) now shows the comms name of the person who made it. The name of the character only shows when that person has no comms name.',
      },
    ],
  },
  {
    date: '16 Dec 2026',
    changes: [
      {
        title: 'Live kills: gentler on zKillboard',
        text: 'After a server restart the map now reads the last hour of kills from zKillboard more slowly, so other tools on the same server are not blocked. For about 6 minutes after a restart the region maps show the hourly kill numbers from EVE, then the live kills as before.',
      },
    ],
  },
  {
    date: '15 Dec 2026',
    changes: [
      {
        title: 'Region maps: Fountain and Kador redrawn',
        text: 'The systems of Fountain and Kador are placed better, so fewer gate lines cross each other. A few systems in The Forge and Domain have moved a little too.',
      },
      {
        title: 'Live Kills Radar on the region maps',
        text: 'On a region map, a system where a player ship was killed in the last 5 minutes shows three faint red rings that grow slowly outward, once. Several systems play one after the other, the oldest kill first. A kill you have not seen yet still plays when you switch to its region. The tick box Live Kills Radar in the top row, right of Centre on me, switches the rings off. It only works while the kills come live from zKillboard.',
      },
      {
        title: 'Jump range: where miners and ratters died',
        text: 'While a jump range is shown, a system in range where a mining ship or a ratter was killed by players in the last hour gets a coral circle with M (miner) or R (ratter), on the region map and in the list of the jump range window. Hold the mouse on the system or on the circle to see which ship died and how long ago. A ratter is a guess: rats were shooting the ship too, or it is a ship often used against rats.',
      },
      {
        title: 'Search your assets: the totals count ships with their fit',
        text: 'In the Search your assets window, Total value and the value beside each system name now count every ship found with its fit and cargo, the same as the value on its row. What is fitted to a ship that is also listed is not counted twice.',
      },
      {
        title: 'Asset windows can be made bigger by their corner',
        text: 'The windows Assets search, Full Asset Details and See fit can be made bigger or smaller with their bottom right corner. The list inside grows with the window, the corner follows the mouse and the top of the window stays where it is.',
      },
      {
        title: 'High level overview: short names of gas and ore sites',
        text: 'A gas or ore site typed by hand with only the first word of its name, for example Vital, now gets its ISK in the High level overview too.',
      },
    ],
  },
  {
    date: '14 Dec 2026',
    changes: [
      {
        title: 'A T on a character that is training',
        text: 'On the map, the portrait of one of your characters shows a small T in its top left corner while that character has a skill training: green when it is in the clone you chose as its training clone, white in any other clone. Hold the mouse on the portrait to read which. EVE updates this about every two minutes. Only characters added with Permission to read character assets from 14 December 2026 on can show it (add an older one again once).',
      },
      {
        title: 'Assign Training clones',
        text: "On the Characters page, the comms name row has a new button, Assign 'Training' clones. It opens a list of your characters with a Training clone drop-down for each: pick the clone that character trains in. A clone with an implant that raises Perception, Memory, Willpower, Intelligence or Charisma has a green background, clones in a Home system come first, and the name of the character you are choosing for is orange.",
      },
      {
        title: 'Jump fatigue',
        text: 'On the region map, the jump range window has a Jump fatigue block: every online friend who has jump fatigue, the system they are in, their fatigue now and when they last jumped. Hold the mouse on a system in range to see the fatigue after jumping there and the wait before the next jump. Right-click a system in range and pick Add as next jump to plan a chain of jumps. Click the title Jump fatigue to fold the block away. A character shows its fatigue once it has been added again with Permission to read character assets.',
      },
      {
        title: 'A tidier jump range window',
        text: "On the region map, the jump range window is narrower. Don't cover systems sits on the title line, the drop-downs are shorter, the jump range and the number of systems in range share one line, the list heading says ly for light years, and every system name stays on one line with its security number.",
      },
      {
        title: 'Target Likelihood Score box',
        text: "The box on the region map that sets what counts most in the target score is now called Target Likelihood Score. Drag it by its grey top bar. Tick Lock so the marker and the numbers can't change by mistake. Drag its bottom right corner to make it smaller or bigger. Hold the mouse on the i (or click it) to see what Rats, Kills and Jumps do.",
      },
      {
        title: 'Permission to read character assets',
        text: 'On the Characters page the tick box is now called Permission to read character assets: it only lets the map read what your characters have, nothing can be taken. Each permission it asks EVE for now says what it is used for.',
      },
      {
        title: 'No white flash when a map opens',
        text: 'Opening a map no longer shows the light look for a moment before your dark one.',
      },
    ],
  },
  {
    date: '13 Dec 2026',
    changes: [
      {
        title: 'A C on a friend with a cyno fitted',
        text: 'On the region maps the lime Friends circle shows a C wrapped round the number when a friend in that system has a cyno fitted in a high slot. A friend alone with a cyno shows a bold C. The Friends rollover marks that character with a small lime circle with a C. This is read by the server for characters added with Permission to read character assets, and the game updates that list about once an hour.',
      },
      {
        title: 'Set the C by hand',
        text: 'Right-click the lime Friends circle on a region map: a row for each friend there sets the C, or takes it off again, for everyone on the map at once. The rollover says who set it. A C set by hand goes away when that character changes to another type of ship.',
      },
      {
        title: 'Friends in the jump range list',
        text: 'In the jump range window a system that holds friends has the small lime circle in front of its name, with the C when one of them has a cyno fitted. Click the row to go to that system. The rollover of a system in range names the characters with a cyno fitted there.',
      },
      {
        title: 'Fuel for a covert bridge and for a conduit jump',
        text: 'On the region map, with a jump range shown for a Black Ops, the rollover of a system in range now also says what a bridge to that system costs for your friends in the start system, and what a conduit jump costs. The bridge cost uses the weight of each ship with the armour plates fitted to it. The server reads the fit by itself for characters added with access to character assets. A ship whose fit is not known is counted with nothing fitted, and the line says how many. A running afterburner or microwarpdrive is never counted.',
      },
      {
        title: 'A tidier system rollover on the region map',
        text: 'The system name is gold, with the region on the same line. In jump range is green, Not in jump range is orange, and the fuel labels are gold.',
      },
      {
        title: 'Right-click a system in the jump range list',
        text: 'A right-click on a system name in the jump range window opens the same menu the system has on the map: set a route, add a waypoint, copy the name.',
      },
      {
        title: 'Type the numbers of the target score triangle',
        text: 'The three percentages beside the triangle are now boxes you can type into, so three numbers someone passes on give you the same scores. Type two of them and the third fills itself in. The marker now always sits on whole percents.',
      },
      {
        title: 'Back to the region map you looked at before',
        text: 'A green button, Back to and the name of a region, sits just left of the Region maps button on the wormhole map, and just left of Back to wormhole map on the region map. On the wormhole map it opens the region map you looked at last, at the same place and zoom. On the region map it goes to the region you looked at just before, one region per click. The region you looked at last is also the first row of the Go to region or system lists. It is remembered until you refresh the page.',
      },
      {
        title: 'The Region map button is now called Region maps',
        text: 'Thera and Turnur are no longer first in its list. They stand among the regions, by name.',
      },
      {
        title: 'The Sounds button has moved',
        text: 'It now sits at the top left, beside the Ariadne version, at the same spot on both maps.',
      },
      {
        title: 'Region map: Show whole region keeps a tall region in the middle',
        text: 'A tall region such as Kador is no longer pushed far to one side to keep its systems out from under the Extra info box. It zooms out a little instead.',
      },
    ],
  },
  {
    date: '12 Dec 2026',
    changes: [
      {
        title: 'Region map: up to four Extra info choices, and you pick where each one sits',
        text: 'You can now tick up to four of Jumps, Kills, Rats, Target score, Skyhooks and Assets at once. The band round a system splits between them: two halves, three parts in a Y, or four parts in an X. A small square after the words Extra info is drawn the same way, with the letter of each choice in its part. Drag one part onto another, or click one and then the other, and the two swap places. Sovereignty is now called Sov, and unticking every box shows nothing. A Skyhook that opens soon has a dim green band. Kills starts coral.',
      },
      {
        title: 'Region maps: 25 regions redrawn',
        text: 'Newer hand-made layouts for 25 regions, among them Lonetrek, Deklein, Fountain, Venal, Vale of the Silent, Tenerifis and Perrigen Falls.',
      },
      {
        title: 'Region map: Target score, for finding targets',
        text: 'The box at the top of the region map (now called Extra info) has a new tick box, Target score. Every system gets a number from 0 to 100 for how likely you are to find a target there, from the last hour: rats killed push it up, player kills cut it down (older kills count less) and jumps cut it down a little. While it is ticked, a small triangle is shown with Rats, Jumps and Kills at its corners and a blue marker. Drag the marker toward a corner to make that number count more. The three percentages beside it say where the marker is, so you can pass a good setting on. Drag the triangle by its border or its numbers to move it. The jump range window lists its systems by target score, best first.',
      },
      {
        title: 'Region map: Friends has its own tick box and a lime circle',
        text: 'Friends is no longer one of the Additional Info choices, so it can be on together with two others, for example Kills and Rats. It has its own tick box at the right end of the Additional Info row. A system with friends in it shows a lime circle with how many; the system with the most friends has the biggest circle. Hold the mouse on the circle for a list: ship picture, ship type, character name with comms name, and the name of the ship. Your own characters are orange. While Friends is ticked the words after the numbers are short: K for kills, R for rats, J for jumps.',
      },
      {
        title: 'Kills lists are more compact',
        text: 'The list of kills you get when you hold the mouse on a kills number is narrower, its rows are lower and there is a thin gap between two kills. On the wormhole map, the region map and the route strip.',
      },
      {
        title: 'High level overview: see what there is to do in your chain',
        text: 'Right-click an empty bit of the wormhole map and pick High level overview, then Gas, Exploring, Combat, Mining or Ariadne Hero. Every wormhole system then shows only its top line and a small label for each type of site of that kind scanned there, with how many, for example 2 Garrison. Gas, Mining and Combat also show the ISK under the system. Hold the mouse on the labels for the full names and the ISK of each site. Ariadne Hero shows what still needs scanning.',
      },
      {
        title: 'High level overview: a bar shows that it is on',
        text: 'While the overview is on, a bar under the buttons of the wormhole map says High Level Overview mode. Its drop-down list switches to another kind and its red cross switches the overview off. The overview also ends when you press Esc, right-click a system, click a character portrait or click the Region map button.',
      },
      {
        title: 'High level overview: hacking sites',
        text: 'Under Exploring each relic and data site has a one-word label, for example Quarry or Survey. Relic sites are yellow and data sites orange, relic sites first. Sites not scanned to a name, Rampant and Collapsed D.C. have a thin light grey line and come first.',
      },
    ],
  },
  {
    date: '11 Dec 2026',
    changes: [
      {
        title: 'A new alert: Signature proximity',
        text: 'In My system alerts (right-click empty space on the wormhole map) there is a fourth kind of alert. Type a part of a signature name, for example Rampant or Vital, or a kind of site such as Gas Site. Pick the class and effect of the system if you want, your home chain and how many wormhole connections from Home. You get one Discord ping for each matching signature that someone pastes into the Signatures window of a system that near. It can only find signatures that have been scanned and pasted.',
      },
      {
        title: 'New names for the four kinds of alert',
        text: 'In My system alerts the drop-down Alert me about now lists WH proximity, K-Space proximity, Signature proximity and Wormhole Type, each with an example after it.',
      },
      {
        title: 'The Wanted sign is your choice',
        text: 'Every alert in My system alerts now has a tick box Show a Wanted on the system. Unticked, you still get your Discord ping, but nobody sees a WANTED sign on the system. It starts ticked, except for a Signature proximity alert.',
      },
      {
        title: 'Drop-down lists in My system alerts open in the right place',
        text: 'The lists of the drop-downs in the My system alerts window now open under their own box wherever the window is on the screen, and show their rows without a scroll bar where there is room.',
      },
      {
        title: 'Remove waypoint',
        text: 'While a route is shown, right-click a system that is a waypoint of it: the menu now has Remove waypoint. The first choice under Add waypoint is now called At beginning.',
      },
      {
        title: 'The Ariadne version on the top bar',
        text: 'The top bar now says Ariadne version and the date and time of the update, in small letters at the top left. The full words are still at the top of Map settings, Appearance.',
      },
    ],
  },
  {
    date: '10 Dec 2026',
    changes: [
      {
        title: 'Small regions no longer fill the whole screen',
        text: 'On the region map, Show whole region now stops zooming in at a size where the systems are easy to read. A small region gets an empty dark border round it and sits in the middle of the space under the Additional Info box. Big regions look the same as before.',
      },
      {
        title: 'Wormholes stay inside the region',
        text: 'On the region map, the half systems that show a wormhole are now placed inside the edge of the region whenever there is free room, so fewer of them end up outside it.',
      },
      {
        title: 'The route band goes away behind you on the wormhole map',
        text: 'When you fly a route through wormholes, the coloured route band on the wormhole map now ends at the system your character is in. The connections you have already flown through no longer keep the band.',
      },
      {
        title: 'Both signatures on a wormhole of the region map',
        text: 'Put the mouse on a half system on the region map: the rollover now gives the signature at both ends and says which system each one is in, for example In Turnur: Sig ABC-123, then In J123456: Sig DEF-456.',
      },
      {
        title: 'Route pins no longer cover the system name',
        text: 'On the wormhole map the green D pin and the numbered waypoint pins now hang below the top line of a system, so the full system name always shows.',
      },
      {
        title: 'Destination on the route strip',
        text: 'The last row of the route strip now says Destination for every route, also when it has no waypoints.',
      },
      {
        title: 'Route menu: new order and colours',
        text: 'In every right-click route menu Set route now comes first (green), then Add waypoint (yellow), Show route here (light blue) and Avoid system (red). Go to region map and the two buttons Region map and Back to wormhole map are blue, and the two buttons are the same size at the same place at the top of the screen.',
      },
      {
        title: 'Menus stay open when you click their row',
        text: 'A click or right-click on a menu row that has already opened its own list, such as Set route now with its characters, no longer closes that list.',
      },
      {
        title: 'Jump range: easy way back',
        text: 'In the jump range window the line above the region names now reads Regions in range from SYSTEM in REGION are: and both names can be clicked to go back there. The name in the window title does the same. Clearing the jump range puts the whole region back on screen.',
      },
    ],
  },
  {
    date: '9 Dec 2026',
    changes: [
      {
        title: 'Jump range on the region map',
        text: "Right-click a system on the region map, choose Show jump range from here and pick a ship class. Every low-sec and null-sec system that ship can jump to gets a violet dashed line and a violet tint, and the start system is cross-hatched. The rollover of a system in range gives the distance in light years and the jump fuel in isotopes. A window lists every system in range by region: click a region or a system to go there, the marks stay on. In the window you set the ship class, your Jump Drive Calibration and Jump Fuel Conservation levels, and Don't cover systems, which keeps the window at the right edge with the region beside it. The red cross clears the range.",
      },
      {
        title: 'Go to region map is green',
        text: 'In the right-click menu of a k-space system on the wormhole map, the row Go to region map is green, like the Region map button.',
      },
      {
        title: 'Easier right-click on a system beside a wormhole',
        text: 'On the region map the right-click area where a wormhole joins a system is smaller and only outside the system, so a right-click on the system itself opens the system menu. The whole-region view also keeps half systems on the screen.',
      },
      {
        title: 'See who died: kill lists on the route list and the region map',
        text: 'Put the mouse on a kills number of 1 or more, in the route list or inside a system on the region map, and a list opens beside it: every ship and pod killed there in the last hour, with the victim, the value and the time. Click a row to open that kill on zKillboard. The Total kills on route number lists the kills of the whole route. Clicking a kills number still opens the system on zKillboard.',
      },
      {
        title: 'Waypoint and destination pins on the wormhole map',
        text: 'While a route is shown or set, its destination gets a green pin with D and each waypoint a blue pin with its number, right after the system name on the wormhole map, like on the region map.',
      },
      {
        title: 'The followed character is marked on the top bar',
        text: 'While Follow character is ticked, the portrait of the character being followed has a box round it on the top bar, in the colour of the crosshair.',
      },
      {
        title: 'A signature keeps the name of who scanned it',
        text: 'The character who first added a signature stays next to it in the Signatures window. Deleting a system and bringing it back with Undo no longer puts another name on its signatures.',
      },
      {
        title: 'Homes are set by Managers and Admins',
        text: 'Only a Manager or an Admin of the map can tick Home system or change the Home Name in the Edit system window. For everyone else the tick box and the name are pale. Lock in the right-click menu of a system is shown to Managers and Admins only.',
      },
      {
        title: 'A Home stays a Home',
        text: 'A Home that is deleted from the map and added again later comes back as a Home, with its Home Name.',
      },
      {
        title: 'A higher chime for a bubble on your route',
        text: 'When the red BUBBLED on your route message comes up, a chime at twice the usual pitch plays with it. Only when Sounds is switched on.',
      },
      {
        title: 'A tidier right-click menu',
        text: 'In the right-click menu of a system, Show route here, Set route now, Add waypoint and Avoid system come first, and the older rows (Add to Routes Window, Jump From, Jump To) are at the bottom. The old Waypoint row is gone: Set route now and Add waypoint do its job. Add waypoint is cyan and Avoid system is orange.',
      },
    ],
  },
  {
    date: '8 Dec 2026',
    changes: [
      {
        title: 'Add waypoints to your route',
        text: 'While a route is shown, right-click a system on either map or a name on the route strip and pick Add waypoint: In front, At end, or Add waypoint (most efficient journey), which puts it where it adds the fewest jumps. The route strip, the route guide on both maps and EVE get the whole journey. On the route strip a waypoint has the label Waypoint 1, 2 and so on and the last system has the label Destination; the cross after a label takes it off the journey. On the region map a waypoint has a blue pin with its number and the destination a green pin with a D. Waypoints last for this route only.',
      },
      {
        title: 'Sounds',
        text: 'A short chime when your character reaches a waypoint or the destination, or when the next part of a route in parts begins. At a waypoint and at the destination a voice follows it. Switch it on with the Sounds button on the top bar of either map, or in Map settings, Appearance, Windows: Play a sound with on-screen messages, Message sound volume and Add the spoken words. It starts switched off.',
      },
      {
        title: 'Clear route button is easier to see',
        text: 'The Clear route and Cancel route buttons on the route strip are brighter.',
      },
      {
        title: 'Avoid a system on your route',
        text: 'While a route is shown, right-click a system on either map or a name on the route strip and pick Avoid system (this route only). The route goes round that system, and a route that is set in EVE is sent again. The avoided systems are listed on the route strip under the heading Avoided systems (only for this route), each with a cross to take it off, and an avoided system has a no-entry sign on the region map. The list is forgotten when the route is cleared or finished.',
      },
      {
        title: 'Wormhole class and storms on the route strip',
        text: 'The blue First / Next box now says the class of the wormhole system you splash into, in front of its name, in that class colour. The class column of the route strip uses the class colours too. A system on the route that is in a storm shows the storm cloud and the storm type after its name, with the effects in the rollover (when Show storms is ticked).',
      },
      {
        title: 'Signatures window shows the wormhole class again',
        text: 'A wormhole signature whose type leads to one class only shows that class after the type again in the Signatures window, also after the destination has been picked.',
      },
      {
        title: 'Rolling Assistant: wider wormhole type list',
        text: 'The Wormhole type drop-down of the Rolling Assistant is as wide as its longest row, so no row is cut off.',
      },
    ],
  },
  {
    date: '7 Dec 2026',
    changes: [
      {
        title: 'Routes to a station or structure from your assets',
        text: 'Right-click a station or structure name in the Assets search window or in Full Asset Details to get Show route here and Set route now. The station rows in the menu Assets in this system open the same two choices. The route ends at that station: the last row of the route strip shows an outline square and the station name, and when you arrive in the last system the blue box says Dock at with the station name. This also works for a structure in a wormhole system.',
      },
      {
        title: 'Routes end at the trade hub station',
        text: 'A route or destination that ends in Jita, Amarr, Dodixie, Rens or Hek now takes you to the main trade station there, not only to the system. The last row of the route strip shows the station as an outline square with its short name, for example Jita 4-4 CNAP Trade hub. To switch it off, untick End at trade hub station, the last row of the Routes settings.',
      },
      {
        title: 'Right-click for routes in more places',
        text: 'Right-click a system name on the route strip, or a system name in the Routes, User Routes and Routes By windows, to get Show route here and Set route now, the same as on the maps.',
      },
      {
        title: 'Add to Routes Window',
        text: 'The menu row Add Route is now called Add to Routes Window (visible to all), because that is what it does: it adds the system to the list in the Routes window that everyone on the map sees. In that window a system with a custom name now shows its own name first.',
      },
      {
        title: 'Quick links box stays on the screen',
        text: 'On the region map the User routes quick links box can no longer end up below the edge of the screen after it was dragged.',
      },
    ],
  },
  {
    date: '6 Dec 2026',
    changes: [
      {
        title: 'Connection lines keep still',
        text: 'On the wormhole map, moving a system close to one connection line of another system no longer changes the shape of the line next to it. Only a line that has to go round the moved system bends.',
      },
      {
        title: 'Assets search: every ship on its own row, with See fit',
        text: "In the Search your assets window every assembled ship now has its own row with its own name. Its value is the hull with its fit and cargo, and a See fit button opens the same fit window as Full Asset Details. A character's ships are listed first, before what is fitted to them.",
      },
      {
        title: 'Assets search: search by kind',
        text: 'Type a kind in pointed brackets in either search box to find only that kind of thing: <ship>, <module>, <implant>, <blueprint>, or any other EVE category such as <subsystem> or <drone>. It also works beside other words, for example Nighthawk <ship>. The second box has a drop-down with the usual ones.',
      },
      {
        title: 'Assets search: your Homes in the drop-down',
        text: 'The drop-down of the second search box lists the system the window was opened from and every Home on the map, to search only that system. When no system is chosen, the top of the window says Searching whole universe.',
      },
      {
        title: 'Ariadne version',
        text: 'The top line of Map settings, Appearance now shows which Ariadne version the server is running.',
      },
    ],
  },
  {
    date: '5 Dec 2026',
    changes: [
      {
        title: 'Interface size',
        text: 'A new slider, Interface size, makes the bars, menus, windows and controls around the maps smaller or bigger. It starts at 80%. The maps are not changed by it, they have their own zoom. Find it in Map settings, Appearance, Windows. Moving it a long way can make things look wrong.',
      },
      {
        title: 'Right-click menus stay on the screen',
        text: 'A right-click menu or side menu that would run off the bottom of the screen now moves up, and a very long one scrolls inside itself.',
      },
      {
        title: 'Assets: one menu on both maps',
        text: 'The row is now called Assets in this system, on the wormhole map and on the region map. It opens Value by character (summary), Full Asset Details and, for wormhole systems, Suitcasing. On the region map you can click it without ticking Assets first. The rows you can click light up under the mouse.',
      },
      {
        title: 'Region map: the assets note is one line',
        text: 'The assets note above the Additional Info box (how old, the refresh button, Show total) is now one line, so the box sits higher.',
      },
      {
        title: 'Map zoom starts at 90%',
        text: 'The Map zoom slider now starts at 90% for a new user. A zoom you have set yourself stays.',
      },
      {
        title: 'Assets: every ship on its own row, with its own value and fit',
        text: 'Two ships of the same type are no longer joined into one row. Each assembled ship has its own row with the name you gave it, the character it belongs to and the station or structure it is in. Its value is the hull plus what is fitted to it and what is inside it, and the ship lists in the rollovers use that value too. Find it on the wormhole map: right-click a system, Show assets info, Full Assets, Full Asset Details.',
      },
      {
        title: 'Assets: See fit',
        text: 'Every ship row has a See fit button. It opens the fit in its own small window, with the total value at the top and a value beside every module, drone and cargo line. Open several to compare them. Copy fit at the top of the window copies the fit for pyfa or the fitting window in EVE. A small coloured corner before a name shows the kind: orange Tech 2, green faction or storyline, blue deadspace, purple officer, red abyssal. Put the mouse on See fit to read the fit without opening it.',
      },
      {
        title: 'Assets: Full Asset Details and Suitcasing are two windows',
        text: 'Full Asset Details lists everything you have in the system. Suitcasing, for wormhole systems, is the window for working out what fits in your freighters, to log off in space until the heat dies down, with the tick boxes.',
      },
      {
        title: 'Remove mass colour from connection lines',
        text: 'With Show mass words ticked, tick Remove mass colour from connection lines to leave the Half and Crit colour out of the line, so only the word shows. Not ticked, the colour stays as in normal Wanderer. Find it in Map settings, Appearance, Wormhole Connection lines, on the same line as Show mass words.',
      },
    ],
  },
  {
    date: '4 Dec 2026',
    changes: [
      {
        title: 'My system alerts: active times',
        text: 'An alert can now be active only between two times of day, and only at the weekend. Outside its times it shows no WANTED and sends no Discord message. The times are in EVE time, with your own local time written beside them. Find it in the My system alerts window, in the row Alert active between (EVE time), under Mass status. An alert left on Any time works as before.',
      },
      {
        title: 'Rolling Assistant from the empty map',
        text: 'Right-click an empty bit of the wormhole map and pick Rolling Assistant to open it with nothing filled in. You pick the wormhole type and its mass status yourself. Opened from a connection it still fills in what the map knows.',
      },
      {
        title: 'FC level: jumps and rats on low-sec and null-sec systems',
        text: "On the wormhole map, with User Information level set to FC, a low-sec or null-sec system shows J and R with a number at the right of its bottom line: jumps through the system and rats killed there in the last hour, from EVE's hourly numbers. Put the mouse on the letter to read what it is. GRUNT does not show them. The setting is at the top of Map settings, Appearance, and is now called User Information level.",
      },
      {
        title: 'A quieter WANTED mark for k-space alerts',
        text: 'A system found only by alerts of the type K-space system is near the chain now shows WANTED in yellow letters on black. The other two alert types keep the solid yellow mark. The rollover on WANTED now says how many people want the system and which type of alert found it, and people with the same alert are listed together.',
      },
      {
        title: 'Grey borders on the windows',
        text: 'The My system alerts, Rolling Assistant and Assets search windows have a grey border in place of the orange-red one, and so has the line round the next steps in the Rolling Assistant.',
      },
      {
        title: 'Tidier region maps: 10 more regions redrawn or improved by hand',
        text: 'Wicked Creek, Insmother, Great Wildlands, Tash-Murkon, Immensea, Heimatar, Metropolis and Cobalt Edge have new hand-made layouts, with smaller changes in Lonetrek and around Zarzakh. On the Metropolis region map there is now clear space beside Turnur for its wormholes.',
      },
      {
        title: 'A Thera half system always opens the wormhole map',
        text: 'On the region map, clicking a Thera half system with EVE Scout above it now goes to Thera on the wormhole map, like the other Thera half systems, as long as Thera is on the wormhole map. The Thera view is still in its right-click menu, as Go to Thera.',
      },
    ],
  },
  {
    date: '3 Dec 2026',
    changes: [
      {
        title: 'The dashed line to a half system shows the time left',
        text: 'On the region map the dashed line from a system to its half system now has the colours of the wormhole map: purple with 4 hours or less left, pink with 1 hour or less, a solid pink line with dim white dashes for IMM and IMM?, and short pink dashes with wide gaps when it is an hour or more past its time. In the rollovers the words about the time left are pink when 1 hour or less is left.',
      },
      {
        title: 'Glide and zoom into a half system',
        text: 'On the region map, click a half system that stands for a k-space system and the map glides and zooms into it, then opens that system region map. The same happens when the character you follow jumps through that wormhole. For a k-space half system from our own wormhole map, the wormhole map is in its right-click menu.',
      },
      {
        title: 'Set a route to a wormhole system from the region map',
        text: 'On the region map, right-click a half system (a wormhole system from our wormhole map, or a Thera or Turnur one) to get Show route here and Set route now. The wormhole systems in the Thera view have the same two rows.',
      },
      {
        title: 'Thera and Turnur wormholes are always on the region maps',
        text: 'Every public Thera and Turnur wormhole of a region is always shown beside its system. The tick box Show Thera + Turnur holes on region map is gone from Map settings, Appearance.',
      },
      {
        title: 'Turnur wormholes are beside Turnur on the Metropolis region map',
        text: 'On the Metropolis region map every public Turnur wormhole now has its own half system beside Turnur, in up to three columns. Click a k-space one to open its region map, right-click any of them for Show route here and Set route now. The rollover of Turnur itself lists the signature in Turnur for each wormhole. A route that goes on through a Turnur wormhole is drawn from Turnur out to that half system.',
      },
      {
        title: 'The Turnur view is gone',
        text: 'Turnur no longer has a view of its own, because everything it showed is now beside Turnur on the Metropolis region map. In the box Go to region or system, Turnur is now one choice. A Turnur half system beside another system takes you to Turnur on Metropolis. The Thera view is unchanged.',
      },
      {
        title: 'Routes can use the Turnur wormholes',
        text: 'Routes can now go through the public Turnur wormholes from EVE Scout, the same way they use the Thera ones. The Routes settings box has a new tick box, Include Turnur connections, under Include Thera connections. It starts ticked.',
      },
      {
        title: 'The Routes settings link is always in the route list',
        text: 'The gold Routes settings link at the bottom of the route list is always there. Clicking it opens the Routes settings box under the route list, also when the box had been dragged somewhere else.',
      },
      {
        title: 'IMM? connections flash too',
        text: 'With Flash on IMM (collapsing soon) ticked in Map settings, Appearance, Wormhole Connection lines, the IMM? connections flash as well as the IMM ones. A flashing IMM connection keeps its pale bars, and an IMM? connection keeps its see-through bars or its dashes, so you can still tell them apart.',
      },
    ],
  },
  {
    date: '2 Dec 2026',
    changes: [
      {
        title: 'An old status clears itself',
        text: 'A system that comes back onto the wormhole map more than 48 hours after it was deleted starts with a clear status. Before, it came back with its old status (Dangerous, Warning and so on) however long ago that was set. A system that comes back within 48 hours keeps its status.',
      },
      {
        title: 'Nebula backgrounds are on from the start',
        text: 'K-space systems on the wormhole map show the nebula of their part of space from the start. To switch them off: Map user settings (the cog icon on the right edge of the map), tab Systems, untick Highlight Low/High-security systems. The cloud icon on the right edge does the same.',
      },
      {
        title: 'Flag connection: the flag icon shows how many flags',
        text: 'When a connection has 2 or more flags, the flag icon on its line shows a small number: how many flags are on that connection. Roll over the icon to read them all.',
      },
      {
        title: 'Mouse: the wormhole map moves like normal Wanderer again',
        text: 'On the Ariadne themes, drag with the left mouse button on an empty bit of the wormhole map to move it. A right-click opens the menu as before. To select several systems with a box, hold Shift and drag with the left button from an empty bit of the map. Blips are still Shift + click on a system.',
      },
      {
        title: 'Mouse wheel zooms the wormhole map again',
        text: 'The mouse wheel and a trackpad pinch zoom the wormhole map again on the Ariadne themes. The "Map zoom" slider in Map settings → Appearance and the "Reset zoom" button above the map work as before.',
      },
    ],
  },
  {
    date: '30 Nov 2026',
    changes: [
      {
        title: 'Tidier region maps: 34 regions redrawn by hand',
        text: 'About half of the region maps have been laid out again by hand, The Forge, The Citadel, Metropolis and Delve among them. Fewer gate lines cross, most of these regions are drawn bigger on the same screen, and some gate lines are led round a busy area. Open the Region map to see them. The other regions follow later.',
      },
      {
        title: 'Mass word and mass colour together, if you like',
        text: 'With "Show mass words" ticked, a Half or Crit connection now also keeps its orange or red in the line. If that is too much, untick "Show mass colour on connection line too" on the same line in Map settings, Appearance tab, "Wormhole Connection lines", and only the word is shown. With "Hollow connections" unticked, the solid lines are a touch thinner.',
      },
      {
        title: 'Ship size letter sits under the mass word',
        text: 'With "Show mass words" ticked, the ship size letter of a connection (for example M) now sits directly under the mass word as one tidy group, the same way it already sat under the lifetime.',
      },
      {
        title: 'IMM? is easier to tell from IMM',
        text: 'The pale stripes on an IMM? connection (the map\'s own guess) are fainter, so it no longer looks like an IMM set by a person, which keeps its solid stripes. Rolling over an IMM? connection now always says "IMM?" with its time, also when the time is written on the line.',
      },
      {
        title: 'Hollow wormhole connections, in a calmer colour',
        text: 'Wormhole connections are now drawn hollow, similar to Wanderer: two thin edges with a dark middle. A Half or Crit connection has its orange or red filling the middle. The normal connection colour is a blue grey that is less bright than before, and the line is a touch thicker. Bubbled, IMM and IMM? connections stay solid so they stand out. If you prefer solid lines, untick "Hollow connections" in Map settings, Appearance tab, "Wormhole Connection lines".',
      },
      {
        title: 'Clear space round a wormhole on the region map',
        text: "On the region map, the short dotted lines out of a wormhole's half system (they show that its chain goes on) now keep clear space from every other system, so they no longer look like a connection to a system near them. The half system picks another side, or the system near it moves away a little.",
      },
      {
        title: 'IMM lifetime button is easier on the eye',
        text: 'In the "Signature Edit" window and in a connection\'s right-click menu, the IMM button has dim letters like the other lifetime buttons while it is not the picked one. Picked, or under the mouse, its letters are white as before.',
      },
    ],
  },
  {
    date: '29 Nov 2026',
    changes: [
      {
        title: 'Green "Back to wormhole map" button',
        text: 'On the region map, the "Back to wormhole map" button at the left of the top row is now filled green, the same look as the "Region map" button on the wormhole map. The two buttons that take you from one map to the other now match.',
      },
      {
        title: 'Route menus show where each character is',
        text: 'Right-click a system on either map and open "Show route here" or "Set route now". Each of your online characters now has its location after its name, on the same line: "K-space (Jita 0.9)" with the system name and security number in the security colour, "WH space (J123456)" in grey, or "WH space (Home HQ)" with the Home in orange. The security colour follows "Simpler k-space colours" in Map settings, Appearance.',
      },
      {
        title: 'Rolling Assistant (experimental and still under test)',
        text: 'Right-click a wormhole connection and pick "Rolling Assistant". The window is new: you answer the questions at the top (your aim, unknown mass from other players, a safety margin, how many battleships you have) and it shows each trip as a picture, with the safest option, a riskier option where there is one, and the chance of each outcome. After each trip you click the mass status you see. The wormhole type, its mass status and the known mass through the hole are filled in from the map when it knows them, and you can change them.',
      },
      {
        title: '"Clear route" says less when nothing was sent to EVE',
        text: 'A character in wormhole space that never had any part of the route sent to EVE no longer gets the yellow message about clearing the route in the game. The note "Clear route only works on characters in k-space" beside the button only shows once something of the route has been sent to EVE.',
      },
      {
        title: 'The rest of the rollovers are shorter',
        text: 'The texts that appear when the mouse rests on something are now short and plain everywhere: the route list, the region map, the assets windows and every row of Map settings, Appearance. Times say "hrs" and "mins".',
      },
      {
        title: '"Reset zoom" button on the wormhole map',
        text: 'A new button right of "Redo" at the top of the wormhole map. It puts the map back to the zoom you last set with the "Map zoom" slider (Map settings, Appearance, first row). It has a green border when the map is not at your zoom.',
      },
      {
        title: 'Going to a system keeps your zoom',
        text: 'The search box, "Add System" for a system already on the map, a click on a character and a kill notification now move the wormhole map to the system without zooming in.',
      },
      {
        title: 'A wrong wormhole: the route is made again',
        text: 'With a route set through wormholes, a jump through a wormhole or gate that is not on the route makes a new route from where the character is. The route list and the band on the map change to it.',
      },
      {
        title: 'A wrong gate: the route is sent to EVE again',
        text: 'With a route set, a jump through a gate that is not on the route makes a new route from where the character is. The route list shows it and its waypoints are sent to EVE, so the game flies the same way as the list.',
      },
      {
        title: 'Follow character: the crosshair is on the right character',
        text: 'The crosshair now always marks the character named in the "Follow character" drop-down, also before you have picked one yourself.',
      },
      {
        title: 'Shorter rollovers',
        text: 'Many rollovers are now shorter and plainer: the time left on a connection, the region map\'s top row and its "Additional Info:" box, the quick links box, the Routes settings box, the route list, "Follow character" and Undo / Redo.',
      },
      {
        title: 'Old 1H connections go on time',
        text: 'A connection on 1H is now deleted 3 hours past its max time, also when the server was off for the night.',
      },
    ],
  },
  {
    date: '28 Nov 2026',
    changes: [
      {
        title: 'Route settings: "Avoid <1Hr" and "Avoid IMM and IMM?"',
        text: 'The "Routes settings" box has two new tick boxes in place of "Include EOL". "Avoid <1Hr": routes do not use a connection on 1H. "Avoid IMM and IMM?": routes do not use a connection set to IMM, or one the map shows as "IMM?". A new user starts with "Avoid IMM and IMM?" ticked.',
      },
      {
        title: 'Thera routes follow the map',
        text: 'For a Thera hole that is on the map, routes now go by the connection on the map, so a lifetime someone sets by hand counts. A Thera hole that is not on the map still goes by the time from EVE Scout.',
      },
      {
        title: 'Appearance settings tidied',
        text: '"Show lifetime words", "Lifetime style:" and "Show mass words" each have a row of their own with the small reset arrow, like the other settings. Resting the mouse on a reset arrow no longer brings up a second, white rollover.',
      },
      {
        title: 'Rollover information size',
        text: 'A new slider "Rollover information size" in Map settings, Appearance, "Wormhole Connection lines" makes the information next to the mouse on a connection bigger. A probably IMM connection now says "IMM?" before its time there, and the writing on the pink labels is pale grey, not bright white.',
      },
      {
        title: 'A green "Region map" button',
        text: 'The "Region map" button at the top of the wormhole map is filled green, so it is easy to find. With "Show mass words" ticked, a connection no longer has the thin mass line inside it as well: the word says it.',
      },
      {
        title: 'Connections past their time',
        text: 'A 1H connection that the map marks "IMM?" (probably IMM) turns into a pink dashed line once it is an hour past its max time: the hole is very likely gone. This is always on: the tick box for it in Map settings, Appearance is gone. The time box of such a connection is pink, not red: red on a connection now only means a bubble.',
      },
      {
        title: 'IMM shows how old it is',
        text: 'With "Lifetime style:" on "Max time left", a connection that a person set to IMM shows "IMM +12m": it was set 12 minutes ago. Roll over the line to read "IMM manually set 12m ago". The map removes an IMM connection 60 minutes after it was set.',
      },
      {
        title: 'Calmer colours and less flashing',
        text: 'The pink of 1H and IMM connections is darker and less glaring, the bars across an IMM line are light grey, and the IMM labels are a softer pink. For new users the flashing of IMM and 1H connections starts switched off, and "Lifetime style:" starts on "Max time left" (Map settings, Appearance, "Wormhole Connection lines").',
      },
      {
        title: 'Tidier words on connections',
        text: 'With "Show lifetime words" ticked, the ship size letter (S, M, H, XL) sits under the lifetime instead of beside it, and on a level connection the IMM label is two short lines.',
      },
      {
        title: 'Appearance settings: a big clean-out',
        text: 'Map settings, Appearance is much shorter. Many sliders are gone and fixed at good values (line thickness, foot size, word sizes, eye size, the crosshair\'s shape, bubble outline). The block for connections is now called "Wormhole Connection lines". The "Region map" block is at the bottom, and there is a second "Reset all to default" button at the top. Comms names are now always shown.',
      },
      {
        title: 'Less on the map from the start',
        text: 'For a calmer map, the lifetime and mass words on connections and the wormhole direction arrows now start switched off. Switch them on in Map settings, Appearance, "Wormhole Connection lines". With the words off, they show next to the mouse when you roll over a connection. Some start values changed too: the Home system starts grey with square ends, the selected system starts light purple, \'eyes\' start grey.',
      },
      {
        title: "Lifetime style: Wanderer's words or max time left",
        text: 'A new drop-down "Lifetime style:" in Map settings, Appearance, "Wormhole Connection lines" chooses how a wormhole\'s lifetime is written: Wanderer\'s words (such as 4H) or the max time left (such as 3h15, meaning 3 hours 15 minutes). You see one or the other, never both. With "Show lifetime words" ticked it is written on the connection, otherwise it shows next to the mouse on rollover. It replaces the tick box "Show max time left".',
      },
      {
        title: 'IMM without flashing: white bars',
        text: 'If you untick "Flash on IMM (collapsing soon)", an IMM connection no longer looks like a 1H one: it gets solid white bars across its pink line. A "probably IMM" connection (the word IMM?) now has the same bars, half see-through, in place of the pink dashes with black gaps. The IMM and IMM? labels are pink with white writing, not red.',
      },
      {
        title: 'No flashing unless you tick it',
        text: 'The red box of a wormhole that is past its max time left now flashes only while "Flash on 1 hour left" is ticked. With the three flash tick boxes unticked, nothing on a connection flashes.',
      },
      {
        title: 'A flagged connection still shows its lifetime',
        text: "The rollover of the flag icon on a connection now also says the connection's lifetime and mass when they are not written on the line.",
      },
      {
        title: 'Connection ends are easier to see',
        text: "On the dark theme, the dashed area that appears when you roll over the end of a connection (where you right-click to report a bubble, add 'eyes' or flag the connection) is now light grey and easier to see.",
      },
    ],
  },
  {
    date: '27 Nov 2026',
    changes: [
      {
        title: 'Region map: "To Home" says which Home',
        text: 'When the map has more than one Home, the green words above a wormhole half system on the region map name the Home its chain reaches, by its Home Name (for example "To Home HQ"), and the green line in its rollover says "... currently connects to the HQ home chain". A Home without a Home Name is shown by its system name. With one Home it still says "To Home".',
      },
      {
        title: 'Region map: how many splashes to reach Home',
        text: 'The rollover of a wormhole half system on the region map now says how many wormhole jumps it is from the k-space system beside it to Home, for example "3 splashes to reach Home (HQ)". If its chain reaches more than one Home, each Home gets its own line. It replaces the line "... more connections behind it" there.',
      },
      {
        title: 'Unjumped wormhole marks: the rollover lines up',
        text: "On the wormhole map, the rollover of the small marks under a system for its unjumped wormholes now sits straight above the mark the mouse is on, at every map zoom. Before, it slid sideways when the map was zoomed in or out and could show the neighbouring mark's signature.",
      },
      {
        title: "Our things on Wanderer's new Characters page",
        text: 'Wanderer has a new Characters page with three views (cards, table and an EVE-style character selection). It now has our things too: the "Comms name" bar near the top, the tick box "Permission to read character assets" in the "Authorize character" window (needed for the asset search), and the orange "assets too" mark on every character that was added with that tick box. The old Characters page no longer has to be switched on.',
      },
      {
        title: 'Characters in a system: the whole name is shown',
        text: 'On the wormhole map, the list that opens when you move the mouse onto the people icon of a system is wider while "Show comms name everywhere" is ticked in Appearance, so a character\'s name is no longer cut short by the comms name after it.',
      },
      {
        title: 'My system alerts: finding your Discord user number',
        text: 'Under the "Discord user number:" box two short lines say where to find it: in Discord, right-click your own name in a server\'s member list and choose "Copy User ID" (if that row is missing, switch on Discord settings, "Developer", "Developer Mode"). The box also takes the number in the form Discord writes a ping, <@123...>. You only set it once, it is kept for every map and every character.',
      },
      {
        title: 'My system alerts: "WANTED" systems',
        text: 'Right-click empty space on the wormhole map and choose "My system alerts". There you keep your own list of things you want found. Three types: "WH proximity alert" (a wormhole system you name), "A type of WH system" (by class, effect and where its statics lead) and "K-space system is near the chain (eg Jita)" (a k-space system within a number of gate jumps of a system you name). For each alert you can ask for a home chain, a number of wormhole connections from Home, a minimum connection size, a minimum time left and a mass status. When a system that fits is in the chain, everyone on the map sees the word "WANTED" at the right-hand end of that system\'s bottom line. The rollover says who wants it and why, so nobody rolls it away. Save your Discord user number at the top of the window and a Discord message pings only you when the system is found (the map needs a Discord webhook, set by whoever runs the map). If the find stops meeting your criteria within the next hour because a connection\'s size, time left or mass was changed, a second message tells you which connection changed.',
      },
      {
        title: 'My system alerts: change, replace and switch off',
        text: 'Each alert in "My alerts list" has a tick box under "Alert Active" (untick it to keep the alert without being alerted), an "Edit" button that loads it back into the rows below so you can change it, and "Remove". Adding a second alert for a system you already have an alert for asks whether to replace the old one. The name boxes list the systems that start with what you type, with class, effect and statics in the map\'s colours. "Text to show on the WANTED system:" is shown to everyone on the rollover when the system is found.',
      },
      {
        title: 'Home Name',
        text: 'In a Home\'s system settings (right-click the system, the pencil icon) the box after "Home system" is now labelled "Home Name:". Give each Home a short name when your group lives in more than one wormhole: the Home shows that name, and the alerts call its chain by it, for example "NAME home chain".',
      },
    ],
  },
  {
    date: '25 Nov 2026',
    changes: [
      {
        title: 'Wanderer 1.105.0 included',
        text: 'Ariadne now includes the newest version of Wanderer (1.105.0). New from Wanderer: Discord kill notifications for a map (Maps page, the cog on a map, the "Notifications" tab) and a "Notification" tab in Map settings.',
      },
      {
        title: 'Signatures window and map highlight each other',
        text: 'Move the mouse onto a wormhole row in the Signatures window that has a "Leads to" system, and that system on the wormhole map gets a see-through yellow wash. The other way round is quieter now: with the mouse on a system, the row that leads to it keeps its yellow background and bold text, without the gold lines above and below.',
      },
      {
        title: 'Signatures: a K162 can lead to "C2/C3"',
        text: 'When you set a signature\'s type to K162, the list of where it leads has a new choice "C2/C3", just above "C4/C5".',
      },
      {
        title: "Bubbles and 'eyes' no longer blink",
        text: "A new bubble or new 'eyes' now simply appear, and 'eyes' that leave simply go. Nothing blinks or fades any more.",
      },
      {
        title: 'Follow character: the same crosshair on both maps',
        text: 'The crosshair on the followed character\'s system now looks the same on the wormhole map and the region map: thin, slightly see-through, with short legs, and it starts out yellow. Its colour, thickness, see-through, gap and leg length are set in Map settings, Appearance, "Follow character", and work on both maps. The orange outline that stays on a system you picked on the region map follows the thickness and see-through settings too.',
      },
      {
        title: 'Simpler k-space colours: one tick box for both maps',
        text: 'Map settings, Appearance, "System boxes", "Simpler k-space colours" now works on the region map too. Unticked: a different colour for every security level on both maps. Ticked: three colours on both maps, blue for high-sec, orange for low-sec, red for null-sec. The separate "True security colours" tick box is gone.',
      },
      {
        title: 'Routes: EVE flies the same route as the map',
        text: 'Often several routes have the same number of jumps, and EVE and the map could pick different ones. When you set a route for one character, the map now sends EVE the waypoints marked with a "+" in the route list, so EVE has no other choice and flies the same systems in the same order. The route list also keeps the same route while you fly along it. In the game every system sent from the map shows a "+", the destination too: that is how EVE shows a route set by an app.',
      },
      {
        title: 'Quick links: the character picked for Follow character',
        text: 'With "Follow character" ticked on the region map, the "User routes quick links" now plan the route for the character picked beside "Follow character" (the rollover says who).',
      },
      {
        title: 'Asset search: items and total value labelled',
        text: 'In the asset search window the number beside the search boxes is now the number of items found (the "How many" column added up), the top right says "Total value:", and each system\'s heading shows its number of items and its value in ISK.',
      },
      {
        title: "'eyes' on structures: take a character off one structure",
        text: "Right-click a structure, \"Add 'eyes'\", and click a character who is already watching it: the character now comes off that structure only, and keeps watching the other structures on the same grid. The dashed line from the 'eyes' to a structure now ends on the right structure when the letter icons slide out of the castle wall icon.",
      },
    ],
  },
  {
    date: '24 Nov 2026',
    changes: [
      {
        title: 'Region map: two cut-off sliders instead of "Contrast" and "Cutoff"',
        text: 'Under the Additional Info tick boxes on the region map there are now two sliders, and you only ever use one of them. "Proportional" starts at far left on 1: every system with a number has a band and the band grows with the number, so the busiest systems stand out; slide right to leave only the busier systems. "Busiest first" starts at far right, where only the busiest system on screen has a band; slide left and the systems appear in order, busiest first, each with a full band. "Friends" and "Skyhooks" have no cut-off: they always get a full band. The old "Contrast" slider has gone. The small grey lines that say how old the numbers are now sit just above the Additional Info box instead of over the map to its right.',
      },
      {
        title: 'Region map: two buttons instead of buttons and tick boxes',
        text: 'The top of the region map is simpler. Two teal buttons are a choice the map remembers: "Show whole region" (the map shows the whole region and comes back to it) and "Centre on me" (the map keeps your character in the middle, zoomed in). The filled button is the choice that is on, the other one is an outline. The slider "Centre on me zoom" beside its button sets how close "Centre on me" zooms: right is closer, left is wider, and it now goes wider than before. With "Centre on me" on, anything that takes you to a system (a character portrait, a search box, opening the region map on a system) ends on that system in the middle and stays there; with "Show whole region" on, it shows the system and then the whole region. The tick boxes "Centre on entry system when the region changes" and "Show full region as often as possible" are gone, and so is the old button that only centred without zooming.',
      },
      {
        title: 'Region map: rarely used settings moved to Appearance',
        text: 'Four settings have left the region map and are now in Map settings, Appearance, under the heading "Region map": "Smooth movement on region map", "Animation speed on region map" (it now starts at 2.5x), "Show Thera + Turnur holes on region map" (now ticked from the start) and "Show storms". A value you already chose is kept.',
      },
      {
        title: 'Region map: "Show known wormholes"',
        text: 'The button "Highlight systems with known wormholes" is now called "Show known wormholes" and has a swirl icon. It also marks systems that have an EVE Scout wormhole to Thera or Turnur, and when you are zoomed in it first goes out to the whole region so you see every crosshair.',
      },
      {
        title: 'Region map: tidier top rows',
        text: "The region name, its search box and the Additional Info box now sit together in the middle of the screen, and the icons in the region map's buttons are bigger.",
      },
    ],
  },
  {
    date: '23 Nov 2026',
    changes: [
      {
        title: 'Flag connection: say that a connection is in use',
        text: 'On the wormhole map, right-click the middle of any connection, or either end of it, and choose "Flag connection". Type a short message (for example that you are out through it and it should not be rolled), choose how long the flag stays (10 to 120 mins, it starts on 60 mins) and click "Set flag". Your character does not have to be in the system. A flag icon then sits on the connection for everyone. Move the mouse onto the flag, the connection or either end to read the message, who set it, how long ago, and "Flag expires in" with the time left in red (with seconds in the last 5 mins). The flag disappears by itself when its time is up. Click the flag icon to open the window again: it lists the flags on that connection, each with a "Remove" button, and anyone can remove a flag. The window opens near the top middle of the screen; drag it by its heading and it stays where you put it.',
      },
      {
        title: 'Connection icons now sit on the line',
        text: 'The small icons of a connection on the wormhole map (the flag, the "Save mass" lock, the jump bridge "B" and the ship size letter) now each sit on the connection line itself, one after the other along it, instead of in a level row beside the middle. With several lines close together it is now clear which line an icon belongs to. When one icon goes, the others move back toward the middle of the line.',
      },
    ],
  },
  {
    date: '21 Nov 2026',
    changes: [
      {
        title: 'Thera: a tidier star of exits',
        text: "When EVE Scout's list of Thera holes changes, the holes that have closed are now removed first and the new ones are placed after, so new exits use the places the old ones left. An unused exit that has lost its connection line is removed straight away. A new exit takes a free place anywhere inside the star, also at the top or bottom end of a column, before a column gets longer, and when there is no free place the columns only get longer on the side away from your chain. Unused exits also move up to close an empty stretch next to Thera. Exits somebody has used never move. When Thera places itself, it and its exits now sit exactly on the map's snap points.",
      },
      {
        title: 'Region map: time remaining on the signature lines',
        text: 'The "Sig ABC-123 to ..." lines in the region map\'s hovers now end with the time remaining when it is known, on the k-space system and on the wormhole half system beside it: "(13hrs remaining)" for a Thera or Turnur hole from EVE Scout, "(at most 13hrs remaining)" for any other wormhole on our map (the same latest closing time the wormhole map shows), and "(IMM)" for a connection set to IMM.',
      },
      {
        title: 'Region map: which signature leads where',
        text: 'On the region map, move the mouse onto a k-space system that has a wormhole: the hover now has a line like "Sig ABC-123 to Thera" for each wormhole from that system, with the signature code in gold and the system it leads to in orange (for a Thera or Turnur hole from EVE Scout also the hours remaining). Move the mouse onto the wormhole half system beside it: its hover is now about that wormhole system (its name and class first) and gives the signature inside it that leads back to the k-space system. A signature is shown when the map knows it: from a signature with "Leads to" filled in, or from EVE Scout. When the chain behind the wormhole reaches the Home chain, a green line says so, for example "Thera currently connects to the Home chain".',
      },
      {
        title: 'How old is that name? Hover on a hand-written name or label',
        text: "Move the mouse onto the custom name on a system's second line, or onto its small custom label tab, on the wormhole map: a hover says how long ago it was written (minutes, then hours and minutes, then days and hours) and who wrote it. For a name it also shows the whole text, so a long name that is cut off on the system can still be read. Only names and labels written from now on have it. The writer is your character in that system, or else your main character; a comms name is shown when there is one.",
      },
      {
        title: 'GRUNT level: a castle icon that makes way for the structures',
        text: 'On User experience level GRUNT the one structure icon is now a small castle wall. Move the mouse onto it: the castle disappears and the structure icons slide in where it was. They stay for 2 seconds after the mouse has left. The hover on User experience level in Map settings, Appearance now simply says what the two levels are for.',
      },
      {
        title: 'Thinner route band on the wormhole map',
        text: "The see-through band that shows a route on the wormhole map is thinner (3 times the connection line instead of 5 times), so it looks more like the region map's and covers less.",
      },
    ],
  },
  {
    date: '20 Nov 2026',
    changes: [
      {
        title: 'User experience level: GRUNT or FC',
        text: "New drop-down at the very top of Map settings, Appearance: User experience level. GRUNT (the start setting) shows less on the map: a system with structures shows one structure icon instead of a letter for every structure. Move the mouse onto that icon and the letters slide out beside it, with their bubbles and 'eyes', and you can right-click them as before. A bubbled structure is always shown, with all the structures of its system. FC shows every structure icon all the time, as before.",
      },
      {
        title: 'Follow character: a thin purple crosshair on the wormhole map',
        text: "With Follow character and with crosshair ticked, the followed character's system on the wormhole map now gets a thin, slightly see-through purple crosshair instead of the gold edge, so it matches the region map and covers less. In Map settings, Appearance, the new Follow character section has trial settings for it: line thickness, colour squares, see-through, the gap round the system and the leg length (0 = no legs).",
      },
      {
        title: 'Follow character: always refocus when the character changes system',
        text: 'New tick box in Map settings, Appearance, Follow character: Always refocus on the followed character when they change system. Ticked (the start setting): every time the followed character changes system the map goes to them, even if you went back to the wormhole map by hand. Unticked: after you go to the wormhole map by hand, jumps in k-space leave you there.',
      },
      {
        title: 'Follow character: the orange outline stays on the way back to the chain',
        text: 'When Follow character takes you from the wormhole map into the region map after a gate jump, the thin orange outline stays on the k-space system where the character came out of the wormhole chain, so you can find the way back. The purple crosshair is on the system the character is in now.',
      },
    ],
  },
  {
    date: '19 Nov 2026',
    changes: [
      {
        title: 'Routes: a wide see-through band with arrows, on both maps',
        text: 'A route now shows as a wide, half see-through band behind the connections it goes through, red for Prefer Shorter and blue for Prefer Safer, with > marks inside the band that point the way to go. The connection lines stay readable on top. The wormhole map and the region map look the same. On the region map the systems on the route no longer get a coloured border.',
      },
      {
        title: 'Thera: the star of exits shrinks back',
        text: "When holes close, exits of Thera that nobody has used move into the free places nearest Thera, so the two columns beside Thera get shorter again by themselves. New holes are no longer put above or through your own chain. Exits someone has visited, written on or put 'eyes' or a bubble on stay where they are.",
      },
      {
        title: 'Crosshairs: the trial setting is gone',
        text: 'The tidy crosshairs of 18 Nov are now the only way. The setting Tidy crosshairs (trial) is no longer in Map settings, Appearance.',
      },
    ],
  },
  {
    date: '18 Nov 2026',
    changes: [
      {
        title: 'Routes: a route that starts in wormhole space keeps all its parts',
        text: 'Set route now to a place outside the chain, for example Thera from home: the route list keeps every part from start to end, with the same numbers. A part you have flown gets FINISHED. Each k-space part is sent to EVE by itself when the character arrives on it.',
      },
      {
        title: 'Routes: a warning only when the route gets more dangerous',
        text: 'The warning before a route is sent now only comes up when the route goes into more dangerous space than the system the character is in. Most dangerous first: Pochven and Zarzakh, wormhole space, null-sec, low-sec, high-sec. A character already in wormhole space flying to Thera gets no warning. Cancel in the warning sends nothing; after Set route now it also takes the route off the map again.',
      },
      {
        title: 'Routes: the blue box says FIRST, then NEXT',
        text: 'The blue box at the top of the route list says FIRST for the first step and NEXT for every step after it. When a route is set it flashes 6 times, and 3 times after every jump or splash. A route that is only shown (Show route here) does not flash. Click any part of the route to make the blue box flash again.',
      },
      {
        title: 'Routes: parts look finished, and Send again only when it helps',
        text: 'A finished part is dimmed: its words, its green edge and its eye, with the FINISHED stamp over the eye. Send again shows only on a part that has been sent and is still being flown, on its last line. Clicking that part sends it to EVE again from where the character is now. Right-click a part to send it to another of your characters.',
      },
      {
        title: 'Routes: the eye never takes you backwards',
        text: 'The eye on a part shows where that part starts, on the wormhole map for a wormhole system or on the region map for a k-space system. Once you are past the start of a part, its eye shows where your character is now instead.',
      },
      {
        title: 'Routes: smaller things',
        text: "Under Prefer Shorter / Prefer Safer the line now shows the chosen words in their button colour and says that then Ariadne and EVE routes should match. When the character reaches the destination, the green message stays 8 seconds and the finished route stays in the list for 20 seconds. On the wormhole map, with Follow character and with crosshair ticked, the followed character's system gets a gold edge instead of the purple crosshair.",
      },
      {
        title: 'Routes: a blue box says what to do now',
        text: 'At the top of the route list a blue box always shows the next step of the route, in bigger letters. For a gate: Jump into the system through its gate. For a wormhole: Splash into the system through the wormhole, with the signature to jump through in gold. The signature comes from EVE Scout for Thera, and from the signatures on the map for our own chain (when the signature has a wormhole type and a Leads to). After a route is set, a short message near the top of the screen points at the blue box.',
      },
      {
        title: 'Routes: a warning when a bubble is on your route',
        text: 'When a route is shown or set through a reported bubble, or someone reports a new bubble on your route, a red warning appears near the top of the screen and a red box stays at the top of the route list: which system the bubble is in, on which gate or connection, how long ago it was reported and by whom. It works for bubbles on wormhole connections and on gates.',
      },
      {
        title: 'Routes: names in the route list are links, and the Routes settings are on the wormhole map too',
        text: 'Click a system name in the route list: a k-space system opens on the region map, a wormhole system is shown on the wormhole map. On the wormhole map the Routes settings link at the bottom of the route list opens the same box of tick boxes as on the region map.',
      },
      {
        title: 'Crosshairs tidied up',
        text: 'Three marks with one meaning each, on both maps. An orange crosshair means look here and always fades after 2 seconds. On the region map a thin orange outline stays on the system you searched for or came in on, so you can find it again. A purple crosshair stays on the character that Follow character follows, when the new tick box with crosshair next to it is ticked. Follow character now waits for its character when it logs off, instead of switching itself off.',
      },
    ],
  },
  {
    date: '17 Nov 2026',
    changes: [
      {
        title: 'Routes: set a route from the wormhole map, also to Thera or any wormhole system',
        text: "Right-click any system on the wormhole map: under Add Route and Add User Route there are now Show route here (blue) and Set route now (green), the same as on the region map. They also work for Thera and every other wormhole system. The route list appears down the left side and the region map does not open. A route through wormholes is shown in parts: the wormhole jumps are done by hand, the gate parts are sent to EVE. Thera's own box in the middle of the Thera view on the region map has the two rows too. When nothing can be sent to EVE yet, the message in the middle of the screen starts with the system to jump into.",
      },
      {
        title: 'Routes: the route is outlined on the wormhole map',
        text: 'While a route is showing in the route list, every connection on the wormhole map that the route goes through gets a coloured outline on both sides: red for the shortest route, blue for the safest, as on the region map. Nothing is drawn on the connection line itself, so its colour, flashing, words and small arrows stay easy to read. The outline goes when the route is cleared or finished.',
      },
      {
        title: "Region map: bubbles and 'eyes' on the gate lines",
        text: "On the region map you can now right-click the end of a gate line, right where it touches a system. Report Bubble works next to null-sec systems: it puts a red flashing ring on that end of the gate, and it goes away by itself 3 hours after it was reported (or use Remove Bubble). Add 'eyes' works on every gate in every security: the character must be online in that system, and the 'eyes' go away when it leaves the system or logs off. Everyone on the map sees them. They are kept in the server's memory, so a server restart clears them. A bubble on a wormhole connection is different: it stays until someone removes it.",
      },
      {
        title: "Region map: 'eyes' keep off the lines and the systems",
        text: 'On the region map an eye now looks for an empty bit of the map: not on a gate line, not on a wormhole line and not on a system. It can sit a little further away, joined to its end by a longer dotted line.',
      },
      {
        title: "Region map: bubbles and 'eyes' on the line to a half system",
        text: "On the region map, the dashed line between a system and a wormhole's half system now shows the same bubbles and 'eyes' as that connection on the wormhole map, at the end they belong to. A bubble is a red ring that flashes (Flash bubbled connections in Map settings, Appearance turns the flashing off). The eye is the same eye as on the wormhole map, with the character name and comms name. Hold the mouse on either end of the line to see which end it is, since when it is bubbled, who reported it and who is watching. Right-click either end to report or remove a bubble (only at an end in null-sec or wormhole space) or to add 'eyes' with one of your characters that is in that system. It is one bubble and one set of 'eyes' seen on both maps, so a change on one map shows on the other.",
      },
      {
        title: 'Region map: longer lines to half systems',
        text: "On the region map, the dashed line between a system and a wormhole's half system is now twice as long, so the bubbles, the 'eyes' and a route arrow have room on it.",
      },
      {
        title: 'Wormhole connections: small arrows point at the K162 end',
        text: 'A wormhole connection on the wormhole map now shows two small arrow heads, in the colour of the line, that point at its K162 end. So you can see at a glance which end has the wormhole type and which end is the K162. The arrows show as soon as a wormhole signature at either end has its type set and its Leads to set to the system at the other end, and they turn round if the type changes. A connection with no such signature has no arrows. On a short connection the arrows sit nearer the ends, clear of the words in the middle. In Map settings, Appearance, Connection lines: Show wormhole direction arrows turns them on or off, and under it you can change their size and thickness and choose double arrow heads.',
      },
      {
        title: 'Signatures: point at a system to find its signature',
        text: 'On the wormhole map, select a system and open the Signatures window. Now move the mouse over a system joined to it, without clicking: the signature that leads to that system is marked with a gold band, and the list scrolls to it if it was out of view. Move the mouse away and the gold band goes. It works for every signature that has its "leads to" system set.',
      },
      {
        title: 'Thera: new holes use the free spaces round Thera',
        text: 'When EVE Scout reports a new Thera hole, its system now goes into the free space nearest to Thera in its column, whatever type the systems next to it are. If that column has no free space it uses one in the other column. A column only gets longer when both are full, so the star round Thera no longer keeps growing over the day. Nothing already on the map is moved for this.',
      },
      {
        title: 'Bubbled connections say !BUBBLED! next to the mouse',
        text: 'Move the mouse onto a bubbled connection on the wormhole map and a box next to the mouse says !BUBBLED! in white letters on red. If the time left or the mass word also show next to the mouse, !BUBBLED! is above them.',
      },
    ],
  },
  {
    date: '16 Nov 2026',
    changes: [
      {
        title: 'Routes: the route list also shows on the wormhole map',
        text: 'When a route is set, the same route list now shows down the left side of the wormhole map too, just right of the icon bar: the parts, the "Send part" button, "In progress" and FINISHED all keep counting your jumps there. The low-sec / null-sec warning box and the messages in the middle of the screen (a part sent, a character has reached their destination) show on the wormhole map as well. While a route is set the list lies on top of any window in that corner; it goes when the route clears.',
      },
      {
        title: 'Routes: an eye on each part shows where it starts',
        text: 'Every part in the route list has an eye at its right end. Click it and the region map shows the system where that part starts, marked like a search pick (from the wormhole map it opens the region map first). For a part through wormholes it is the k-space system with the hole. Clicking the part itself still opens the menu to send it to EVE.',
      },
      {
        title: 'Routes: a finished route clears itself',
        text: 'When the character a route was made for reaches the destination, a bigger green message in the middle of the region map says "(name) has reached their destination" for a few seconds, and the route list and the route line then clear themselves. You no longer have to click "Clear route" after arriving. Nothing is sent to EVE for this.',
      },
      {
        title: 'Region map: Show full region as often as possible',
        text: 'A new tick box in the row of controls at the top of the region map, next to "Centre on entry system when the region changes". Ticked: the region map shows the whole region whenever it can. With "Follow character" on, a gate jump inside the region no longer moves the map, only the crosshair moves to the new system, and a jump into another region plays the usual animation and ends on the whole region. If you moved or zoomed the map yourself, it glides back to the whole region on the next jump. Clicking a neighbouring region also ends on the whole region. While it is ticked, "Centre on entry system when the region changes" is switched off and shown pale, and it comes back as you left it when you untick the new box. Not ticked (the starting setting): everything works as before.',
      },
      {
        title: 'Wormhole map: a bubbled connection turns red and flashes',
        text: 'A connection with a bubble reported at either end now turns red and flashes, so you can see at a glance that it is not safe. This beats every lifetime look: a bubbled connection stays red even when it is IMM or 1H, and the word on the line still tells you its lifetime. The other warnings changed so that red only means a bubble: IMM (set by a person) is now pink and flashes fast, 1H is pink and flashes slowly, and IMM? (maybe IMM) is pink dashes with black gaps and does not flash. On a bubbled line the thin "mass at verge" line inside it is white. Switch the flashing off with "Flash bubbled connections" in Map settings, Appearance, Connection lines.',
      },
      {
        title: 'Bubbles: who reported it, and gone at once',
        text: 'Hover over a bubble on a connection end or a structure: "Reported by" now shows the comms name of the person who reported it (the name they set on the Characters page), because any of their characters may have reported it and a bubble can stay for hours after that character left. Someone with no comms name still shows their character name. When a bubble is removed it now disappears at once, without blinking and fading out.',
      },
      {
        title: 'Assets search: find anything you own, from any system',
        text: 'Right-click any system on the region map, or any system on the wormhole map under "Show assets info", and choose "Assets search". Type part of a name and the window lists every match among your own characters\' assets, also what is fitted to a ship, in a cargo hold or inside a container. Each row shows the item, how many, its value, the character, the station or structure and what it is inside. Rows are grouped by system with the value of each system; click a system to show it on the region map. Only your own characters are searched. (The "Search assets…" box in the region map\'s Assets note has gone: the search is now in the right-click menu.)',
      },
      {
        title: 'Assets search: a second box with AND, OR and NOT',
        text: 'Opened from a system, the second box already says "in" and that system\'s name, so you only see what you have in that system itself. Type anything else in the second box to look for those words instead, and the arrow at its end offers the system again. AND shows rows that match both boxes, OR rows that match either, NOT rows that match the first box but not the second. Both boxes look in everything a row shows, including the names you gave your own ships and containers (shown in quotes after the type), so you can find a container by its name together with everything in it. The window lists at most 500 rows, but the totals always count everything found.',
      },
      {
        title: 'Asset details window: freighters and suitcases',
        text: 'The details window (right-click a system, then "Show details", or "Volume info" then "Click here for details" on the wormhole map) shows the value on every heading. In wormhole systems your assembled freighters start unticked, are shown in red and get the suitcases section, because there they are usually suitcases. In k-space systems freighters start ticked and there is no suitcases section. "Fetch new characters" tells you when all your characters with assets access have been read.',
      },
      {
        title: 'Wormhole map: no more dogleg in a single line next to a system above or below',
        text: 'When one connection line starts at the corner of a system and another system sits straight above or below that corner, the line used to flatten out and then turn back, a small dogleg. A line that is alone at its corner now makes one clean curve to its system. Bundles of lines round a corner keep their smooth shape from yesterday.',
      },
    ],
  },
  {
    date: '15 Nov 2026',
    changes: [
      {
        title: 'Region map: raidable Skyhooks',
        text: 'Additional Info has a new tick box "Skyhooks", between Rats and Friends. Tick it and every null-sec system with a Skyhook that can be raided now, or within about 2 hours, gets a thick band round it: green when the raid window is open now, blue when it opens soon. Inside the system you see the time left, or the time until it opens. Hover the system for the planet (its number in gold), whether it is a lava or an ice planet, and the window times in EVE time. You can tick it together with one other choice, for example Rats: then each gets its own half of the band. The list comes from EVE and is checked every 5 minutes, only while the tick box is ticked.',
      },
      {
        title: 'Wormhole map: connection lines curve smoothly round a system in their way',
        text: 'When many connections leave one side of a system, some of them start round the corner, on the top or the bottom. If another system sits in their way, those lines used to run over it. Now each line drops out of its foot, passes just outside the corner of that system and carries on to its own system in one smooth curve, with the lines sitting neatly inside each other. The more room there is, the further apart the lines spread. Lines with nothing in their way are unchanged, and so are the feet.',
      },
    ],
  },
  {
    date: '14 Nov 2026',
    changes: [
      {
        title: 'Wormhole map: new systems continue the chain in a straight line',
        text: 'When a character jumps into a system that is not on the map yet, the new system now carries on the chain away from Home: on the left side of Home it goes further left, on the right side further right, below Home further down. Several systems leading off the same system are stacked one above the other in the next column, each one step from the one already there, wherever people have put them. A new system never jumps past a system that belongs to another part of the chain, so its line doesn\'t cross it. Jumping out of Home itself puts the new system beside Home, on the side with fewer systems. Home is the system with the "Home system" tick. Map admins can switch back to Wanderer\'s old placement on the Maps page: the cog on the map, General, "Map systems layout" (new maps start on "Straight-line chains").',
      },
    ],
  },
  {
    date: '13 Nov 2026',
    changes: [
      {
        title: 'Wormhole map: two lines below a system sit evenly either side of the middle',
        text: 'When an even number of connections leave the top or the bottom of a system (for example two systems side by side below it), they now leave from points evenly spaced either side of the middle, so the pair looks balanced. With an odd number, one still leaves from the middle. The left and right sides are unchanged.',
      },
      {
        title: 'Thera filled in on the wormhole map',
        text: 'When someone jumps into Thera, or into a system that has a public Thera hole listed on EVE Scout, Thera and every one of its EVE Scout exits appear on the wormhole map within seconds, as real systems with real connections, so they get signatures, bubbles, \'eyes\' and notes like any other system. The exits are set out round Thera, grouped high-sec, low-sec, null-sec and wormhole space, clear of your chain. A Thera you put somewhere by hand stays where you put it if there is room. Exits from EVE Scout have a dashed outline and an "EVE Scout" mark until someone adds signatures in that system, a name, tag, note or label, or a connection of their own. A hole EVE Scout no longer lists turns grey with "?closed?" and "(eve scout)". While Thera is on the map, new holes are added every 5 minutes. The signatures of a Thera hole are linked to where they go, on both sides, as soon as they are pasted. Holes someone deleted don\'t come back by themselves: right-click Thera and pick "Populate connections" to fill everything in again straight away.',
      },
    ],
  },
  {
    date: '11 Nov 2026',
    changes: [
      {
        title: 'Region map: routes through wormholes are sent to EVE in parts',
        text: 'EVE\'s autopilot can only plan by gates, so a route that goes through Thera or another wormhole can\'t be sent to EVE in one go. The route strip on the region map now says so in orange and lists the gate parts of the route ("Part 1: Renarelle to Vlillirier", with the jumps under it). Click a part and pick a character to send that part to EVE. A sent part stays listed, dimmed, with "Sent to" and the character\'s name in gold. When that character reaches the start of the next part, its row turns into a send button ("… is in Munory", "Send part 2: Munory to Ghesis"). The parts stay listed while you fly and jump along the route, also in Thera. Once every part is sent, a green line says so. You jump the wormholes yourself.',
      },
    ],
  },
  {
    date: '10 Nov 2026',
    changes: [
      {
        title: 'Region map: true security colours (tick box)',
        text: 'A new tick box in Map settings, Appearance, Region map: "True security colours". Ticked, every k-space box on the region map (and in the Thera and Turnur view) uses EVE\'s own colour for its exact security, the same colours as "Colour border by security status" on the wormhole map: the outline, the security number and a pale fill. Unticked (as it starts) the region map keeps its three colours: green for high-sec, orange for low-sec, red for null-sec. Saved in your browser.',
      },
      {
        title: 'Routes through Thera fixed',
        text: "Routes now use the public Thera holes from EVE Scout properly. Before, two things in Wanderer's own route finding could leave Thera out: a route stopped using a Thera hole after someone jumped out of Thera through it, and with \"Include EOL\" unticked in the Routes settings almost every public Thera hole was skipped (only holes about to close were used). Both are fixed for the wormhole map's Routes window and the region map's route strip.",
      },
    ],
  },
  {
    date: '9 Nov 2026',
    changes: [
      {
        title: 'Region map crosshairs: orange = what you picked, purple = the character you follow',
        text: 'The orange crosshair now stays on the system you picked (a search box, "(show Jita)", a top-bar portrait, Centre on me, a neighbour region\'s box, opening the region map on a system) until your next pick. It sits round the widest Additional Info band with short arms. When it shows where a character is (a portrait click, Centre on me), it fades out once that character leaves the system. Picking a whole region gives no crosshair. The purple crosshair now only marks the character you follow and moves with them; it fades out when you untick Follow character. Its tick box is now called "Follow character crosshair" (was "Focus crosshair") and is greyed out while Follow character is unticked.',
      },
      {
        title: 'Portrait click and Follow character drop-down slide out to the whole region',
        text: 'With "Centre on entry system when the region changes" unticked, clicking a portrait in the top bar (or picking a character in the Follow character drop-down) on the region map now shows that character\'s system and then slides out to the whole region, like the search boxes. Ticked, the map stays on the system. The message in the middle of the screen (e.g. "Showing …") now sits a little higher so it doesn\'t cover the crosshairs.',
      },
      {
        title: 'Follow character drop-down shows system names',
        text: 'The Follow character drop-down sometimes showed a number in brackets instead of the system name. It now always shows the name.',
      },
      {
        title: 'Region map: Routes settings box',
        text: 'A "Routes settings" box on the left of the region map (under the route strip while a route is shown) has the same tick boxes as Wanderer\'s Routes settings window: Include Mass Crit, EOL, Frigate (frigate-size wormholes), Cruise and Thera connections (Thera only, not Turnur), and Avoid Wormholes, Pochven, Edencom and Triglavian systems. A change shows on the route straight away and changes Wanderer\'s Routes window too. Drag the heading to move the box, double-click the heading to put it back. Close it with the X; open it again with the grey "Routes settings" link in the quick links box or the gold one in the route strip. Where it is and whether it is closed are remembered in your browser.',
      },
      {
        title: 'Region map menu: Show route here (blue) and Set route now (green)',
        text: 'Right-click a system on the region map: "Plan route here" is now called "Show route here" and is blue (it only shows the route on the map, nothing is sent to EVE). "Set route now" is green (it sets the destination in EVE). The character rows under each one have the same colour, so the right one is easy to pick in a hurry.',
      },
      {
        title: 'Wormhole map search box works like the region map one',
        text: 'Picking a system in the gold search box under the "Region map" button on the wormhole map now does the same as the region map\'s own search box: it shows the system with the crosshair, then zooms out to the whole region (unless "Centre on entry system when the region changes" is ticked).',
      },
      {
        title: 'Set route now: set a destination in EVE from the region map',
        text: 'Right-click a system on the region map, then Set route now: pick one character, or All characters at the bottom. The destination is set in EVE straight away and the route shows on the map (with All characters, for the followed character only, because only one route can be shown at a time). Plan route here still only draws the route on the map and sends nothing to EVE. In both lists the character you follow is at the top, with (following) in gold.',
      },
      {
        title: 'Clearing a route in EVE only works in k-space',
        text: 'After Set route now, the button at the bottom of the route strip says Clear route (only works on characters in k-space), or Clear for ALL characters (only works on characters in k-space). EVE has no clear route command for apps, so the map sets the destination to the system the character is in now, and EVE does not accept a wormhole system for that. Characters in a wormhole are named in the note: clear those in the game.',
      },
      {
        title: 'About routes in EVE',
        text: 'A grey About routes in EVE link at the bottom of the route strip opens a box in the middle of the screen that explains what the map can and can not do with routes in EVE, and why the way EVE flies can differ from the line on the map.',
      },
      {
        title: 'Quick links box: move it, gold names, (show Jita)',
        text: 'Drag the User routes quick links box on the region map by its heading to put it anywhere; it stays there, also after a reload. Double-click the heading to put it back. The system names are now gold, and each has a small (show Jita) link beside it: it opens that region, shows the whole region and marks the system with the orange crosshairs.',
      },
      {
        title: 'Orange crosshairs: arms on the corners',
        text: 'The orange crosshairs (region map and wormhole map) now have their four arms on the corners, pointing at the middle, like the purple ones. They no longer cover gate and connection lines that leave a box sideways, up or down.',
      },
      {
        title: 'Gold search box, red Kills, Click here for details',
        text: "The search box that opens under the Region map button on the wormhole map is gold, so it is easy to tell apart. Kills now start in red in the region map's Additional Info box (a new colour Red is in the drop-down), so they no longer look like the shortest route. In Volume info the green button now says Click here for details. In the assets Details window the Suitcases text now says which tick boxes it means: the BLUE ticked rows.",
      },
    ],
  },
  {
    date: '8 Nov 2026',
    changes: [
      {
        title: 'Region map search: a system, then the whole region',
        text: 'Pick a system in the region map\'s search box while "Centre on entry system when the region changes" is NOT ticked: the map shows that system in the middle at full size with the orange crosshairs, then zooms out to show the whole region. Move the map in that moment to stay where you are. With the tick box ticked it works as before: the system goes in the middle and the zoom stays.',
      },
      {
        title: 'Region map: the whole region uses all the free space',
        text: '"Show whole region" (and opening a region) now makes the region as big as it can, keeping every system box clear of the buttons at the top, the region name and search box, the Additional Info box and the route list on the left. Boxes may now sit in the empty gaps beside them. The route list on the left now starts level with the top row of buttons, and the region name and search box line up with the top of the Additional Info box again.',
      },
      {
        title: 'New name: Ariadne',
        text: 'The map now has its own name: Ariadne, a fork of Wanderer. In the old story Ariadne gave Theseus a thread to find his way out of the labyrinth. The name is at the top of this tab and in the browser tab title, and the themes are now called Ariadne Light and Ariadne Dark (the theme you chose is kept).',
      },
    ],
  },
  {
    date: '7 Nov 2026',
    changes: [
      {
        title: 'Custom word for Home',
        text: "In a system's settings window (right-click the card, then the pencil icon), there is now a text box next to the Home system tick box. Whatever you type there (for example Staging) shows on that Home card instead of the word Home. Leave it empty to show Home. Everyone on the map sees it, and Ctrl+Z takes it back like any other change.",
      },
      {
        title: 'Storm swirls behind the cards',
        text: 'The coloured swirl round a system in a storm no longer covers the cards or lines next to it: on the wormhole map it sits behind every card and line, and on the region map behind the gate lines.',
      },
      {
        title: 'Stargate line thickness on the region map',
        text: 'Map settings, Appearance, Connection lines, Stargate line thickness now also sets how thick the gate lines are on the region map (as well as the stargate lines on the wormhole map).',
      },
      {
        title: 'Region map: crosshair fades when Follow character stops',
        text: 'Unticking Follow character fades the purple focus crosshair away if it is still on the system Follow character moved it to, so it no longer stays behind on a system your character has left. If you clicked a system yourself since, the crosshair stays on it.',
      },
      {
        title: 'Wormhole map: no more blank cards',
        text: 'Opening a region map and then quickly going back to the wormhole map no longer leaves some wormhole cards blank.',
      },
      {
        title: 'Thank-you note',
        text: "At the top of this What's new tab there is now a short note on how this map started, with a thank-you to the Wanderer team. Click the name in it to copy it.",
      },
      {
        title: 'Region map: Highlight systems with known wormholes',
        text: 'The region map button that used to be called "Highlight Jspace entry/exit systems" is now called "Highlight systems with known wormholes". It works the same way.',
      },
      {
        title: 'Region map: focus crosshair',
        text: 'The four short arms of the purple focus crosshair now come out of the corners of its box, pointing at the middle of the system, so they no longer sit on top of the lines leaving the system.',
      },
      {
        title: 'Wormhole map: size letters on lines',
        text: 'The S, M, H and XL letters on wormhole lines no longer get in the way of the mouse: hovering a letter now works like hovering the line itself.',
      },
      {
        title: 'Assets: Fetch skill level',
        text: 'In the Suitcases section of the assets Details window, the Fetch skill level button next to a freighter now works. Click it and pick one of your characters (the owner is at the top, in orange): the freighter skill for that freighter type is read from EVE, the skill drop-down jumps to that level and a green tick with the level appears next to the button. Only characters added again with Permission to read character assets ticked since 7 Nov can be read.',
      },
      {
        title: 'Assets: one permission for everything',
        text: 'Assets are now only read for characters added with Permission to read character assets ticked since 7 Nov (that tick now also allows reading skills). Characters added with the old tick count as without asset permission until you add them again on the Characters page.',
      },
      {
        title: 'Assets: easier to read',
        text: 'Clicking Show assets info, Value info or Volume info a second time no longer closes its side menu. In the Details window the drop-downs are easier to read on the dark theme, Everything ticked fits is bigger on a green bar, and the pods line is gone.',
      },
      {
        title: 'Assets: suitcase calculation for freighters',
        text: "In the assets Details window (wormhole map, right-click a system card, Show assets info, Volume info, Details) there is now a Suitcases section at the top. Every assembled freighter in that system is listed with its owner, a skill level (1 to 5) and how full it is. Your ticked things are packed into the freighters ticked under Suitcase?, most valuable first, and a red line tells you how much does not fit and what it is worth. Assembled ships only go into a Bowhead's ship bay; a red ! marks ships with cargo inside, which a Bowhead cannot take. Cargo expanders fitted to a freighter are counted. Add a freighter adds a borrowed one that is in nobody's assets.",
      },
      {
        title: 'Assets: the menu opens by itself, and new characters are read',
        text: 'After you click Show assets info on a system card, the side menu with Value info and Volume info now opens by itself as soon as it is ready. A character you add (with Permission to read character assets ticked) is read at once, without reloading the map; in the Details window, Fetch new characters does the same.',
      },
      {
        title: 'Characters page: who has asset access',
        text: 'Each character on the Characters page that was added with Permission to read character assets ticked (since 7 Nov) now shows assets too, so you can see which characters are up to date.',
      },
    ],
  },
  {
    date: '6 Nov 2026',
    changes: [
      {
        title: 'Assets: volume details, to save or print',
        text: "Right-click a system card on the wormhole map, then Show assets info, Volume info. At the end of the Total volume row, click the green Details button. A window opens with your assembled ships by hull type (freighters in red) and everything else in groups like Gas, P0 to P4, Minerals and Modules; click a group to see its items. Untick anything you do not want to take with you: the totals, and the selected total at the top of the window, only count ticked things. Hover a row to see its value. Save to file makes a spreadsheet file, Print prints the list. Shuttles, capsules and containers themselves are not counted; what is fitted to or inside an assembled ship counts in that ship's value, not in the volumes.",
      },
      {
        title: 'Assets: no numbers on show when screen sharing',
        text: 'The right-click menu of a system card on the wormhole map now says Show assets info, with no number. Hover it and choose Value info (the ISK numbers and places, as before) or Volume info (how much space your things there take up). No numbers are shown until you open one of them.',
      },
      {
        title: 'CRIT word centred',
        text: 'On wormhole connection lines, the word CRIT now sits in the middle of its red box.',
      },
      {
        title: 'Region map: pushed systems no longer land on each other',
        text: 'On the region map, the half wormhole cards push nearby systems aside to make room. Sometimes a pushed system ended up on top of the next one. Now that next system is moved along too, so every system stays readable.',
      },
      {
        title: 'Comms name',
        text: 'On the Characters page you can now set your comms name: the short name you are known by on Discord, e.g. Timmy. Type it in the "Comms name" box and click Save; the name saved now is shown next to it. It is one name for you, the same for all your characters. Everyone\'s \'eyes\' show it in brackets under the character\'s name, so you know who to ask for intel. If someone has not set one, nothing is shown in brackets (the "Main character" chosen in Tracking is no longer shown there). To see it in more places, tick Map settings, Appearance, Watching eyes, "Show comms name everywhere": then it is also shown in the Friends hover on the region map, on rallies, and in the character lists when you hover the people icon on a card.',
      },
    ],
  },
  {
    date: '5 Nov 2026',
    changes: [
      {
        title: 'Your assets on the wormhole map',
        text: 'Right-click a card on the wormhole map and click "Show assets" (under Add Route). It reads your characters\' assets from EVE (the line pulses red while it reads), then shows "Show assets" with the value there: open it to see All characters, then each character (hover for the details), then each station. Click a station to set it as your destination in EVE (not possible in wormhole space). Nothing is read until you click "Show assets"; after that it shows straight away until you reload the page. Refresh assets works at most once an hour. You need "Permission to read character assets" ticked on the Characters page.',
      },
      {
        title: 'Your assets on the region map',
        text: "You can now see where your own characters' things are, and what they are worth. First, on the Characters page, tick \"Permission to read character assets\" when adding a character (characters added before need adding again with it ticked). Then on the region map, tick Assets under Additional Info: each system shows the value of your assets there (billions in cyan, millions in green), with a coloured band round the richest systems. The drop-down under the tick box picks All characters or one character. Hover a system to see each station (yellow), each character's part (richest first) and their ships. Right-click a system, then Assets, to set a station as your destination in EVE. Only you can see your own assets. Prices are EVE's average prices. Ships you are flying in space are left off the map. Tick Show total (in the note on the right) to see the total of everything; leave it off when sharing your screen. Refresh assets works at most once an hour. Also in the Thera and Turnur views (hover and right-click).",
      },
      {
        title: 'Home card: second line tidied',
        text: 'The Home card\'s second line now just says "Home" (it used to say "Home" twice, with a dot between). If a card has more than one word on that line, they are now separated by a comma.',
      },
    ],
  },
  {
    date: '4 Nov 2026',
    changes: [
      {
        title: 'Copy a system name from the region map',
        text: "Right-click any system on the region map (also a half wormhole card or a box in the Thera / Turnur view): the system name at the top of the menu now has a copy icon at its right end, the same icon as the wormhole map's right-click menu. Click it to copy the name, then paste it anywhere, for example into EVE chat.",
      },
      {
        title: 'Routes through Thera and Turnur show in their views',
        text: 'When your planned route goes through Thera or Turnur, the Thera / Turnur view now shows it like the region map does: the holes the route uses are drawn red (shortest) or blue (safest) with an arrow pointing the way, and the boxes on the route get the red or blue border.',
      },
      {
        title: 'Home outline thickness fixed',
        text: "The Home card's outline now has the same thickness as other cards at the same setting (a Home outline of 2 px used to look half as thick). The starting value is now 2 px. Map settings, Appearance, Home system, Outline thickness.",
      },
      {
        title: 'Thera and Turnur: sizes and bands',
        text: "Every Thera and Turnur hole size on the region map now uses the wormhole map's letters S, M, L, H and XL: on the size box on each line in the Thera and Turnur views, on the bottom line of their boxes, on the dashed EVE Scout half cards (Turnur's half card now shows the size too; its security is in the hover) and in the hovers. Holes that take capitals now show XL (they used to show M/L). When a size isn't known yet (for about a minute after the server starts) it shows ?. In the Thera and Turnur views the Additional Info bands, the blip glow and the blip names now fit the bigger boxes.",
      },
      {
        title: 'Storms on both maps',
        text: 'Metaliminal storms now show on the region map boxes and on the wormhole map\'s k-space cards: a storm cloud with a warning triangle, a word for each storm on the top edge ("No cloak" in red for Electrical storms, because nobody can cloak in them, otherwise Gamma, Plasma or Exotic) and a swirl of the storm\'s colour in and round the box. Strong storms (the centre and 1 jump round it) look stronger, weak ones (2 to 3 jumps) paler. Hover the cloud for every effect, the storm\'s centre and how old the report is. The storms come from EVE Scout, reported by players, so they can be out of date. Switch them off with "Show storms" on the region map, under "Show Thera + Turnur holes".',
      },
      {
        title: 'Thera and Turnur holes: signatures in the hovers',
        text: 'On the region map, hover a dashed EVE Scout half card to Thera or Turnur: it now lists the signature in Thera or Turnur, the signature in the k-space system, the wormhole type, the biggest ship, the time left (with the end time in EVE time) and when it was found. Its second line now shows the same size as the hover (S, M, L, H or XL, like the wormhole map). Hover the k-space system\'s own box: it lists each public hole from it, for example "Sig AZR-298 to Thera (15H)".',
      },
      {
        title: 'Thera and Turnur view: both signatures on the lines',
        text: 'In the Thera / Turnur view each line now shows the signature in Thera or Turnur near the Thera end and the signature in the far system right next to the far box, with the size box and time badge between them. The systems nearest the middle sit a bit further out to make room.',
      },
      {
        title: 'New slider: Save mass icon size',
        text: 'Map settings, Appearance, Connection lines has a new slider, "Save mass icon size", just under "Ship size box size". It makes the little yellow padlock on a connection (Save mass is on) bigger or smaller.',
      },
      {
        title: 'IMM now counts up from when it was set',
        text: 'The time in brackets after IMM no longer counts down from 9 minutes (nobody knows how long an IMM hole really lasts). It now shows how long ago someone marked the hole IMM, counting up: IMM (0m), IMM (-12m) and so on. Hover the word for "Set to IMM 12 mins ago, it can close any moment"; when you click the connection the row is called "IMM for". IMM is only ever set by a person, never by the map.',
      },
      {
        title: 'IMM connections are deleted after 1 hour',
        text: 'Before, a connection marked IMM stayed on the map until someone deleted it, sometimes for days. Now the map deletes it by itself 1 hour after someone set it to IMM.',
      },
      {
        title: 'New: "IMM?" (maybe IMM) warning',
        text: 'In the last 15 minutes of a 1H hole\'s max time left (and after it), its word becomes IMM? and its line turns dashed pink and red with thin black edges. It is only a warning that the hole is near the end of its longest possible life: only a person can mark a hole IMM. Switch it off with Map settings, Appearance, Connection lines, "Show maybe IMM". The time in brackets needs "Show max time left" ticked.',
      },
      {
        title: 'Mass lines no longer hide the line colour',
        text: 'The thin HALF / CRIT line down the middle of a connection is now always 40% as thick as the connection line itself, so the line\'s own colour (pink, purple, red, dashed) always shows on both sides, at any "Wormhole line thickness".',
      },
      {
        title: 'Connection words: centred, slimmer, and HALF instead of MASSED',
        text: 'Everything shown on a connection (time word, mass word, lock, size box) now sits together as one group centred on the line, instead of the words floating above it. The word boxes and size boxes have less border round the text, to save space. The mass word and the mass choice when you click a connection now say HALF, like regular Wanderer (it said MASSED). In Appearance, "Show mass words" now sits straight under "Show lifetime words".',
      },
    ],
  },
  {
    date: '3 Nov 2026',
    changes: [
      {
        title: 'Wormhole map: no more empty cards after quick map switches',
        text: 'After switching quickly between the region map and the wormhole map (for example clicking character portraits with Animation speed at its highest), some wormhole map cards could stay as empty boxes until you moved the map. The map now checks again which cards are on screen a moment after it stops moving, so every card you can see is filled in.',
      },
      {
        title: 'Region map: a clearer focus marker',
        text: 'The system the region map is focused on no longer gets a thick purple outline, which got lost among the other borders. Instead a thin purple rounded box sits round it, just outside even the widest Additional Info band, with four short purple lines pointing in from top, bottom, left and right. The top bar tick box is now called "Focus crosshair" (it was "Purple outline") and remembers the same on/off setting.',
      },
      {
        title: 'Region map: two Additional Info choices at once, each in its own colour',
        text: "In the region map's Additional Info box you can now tick two of Jumps, Kills, Rats and Friends at the same time. The band round each busy system is then split down the middle: the left half for the left tick box, the right half for the right one, and the box shows both numbers. Each choice has its own colour: tick a box and a colour drop-down appears just under it (starting colours: Jumps teal, Kills coral, Rats amber, Friends lime; \"Reset colours\" puts them back). The Contrast and Cutoff sliders work on both: the left choice's numbers are shown above each slider, the right choice's under it. With two ticked, untick one before choosing another. Unticking the last box is the same as ticking Nothing. Your choices and colours are remembered in your browser.",
      },
    ],
  },
  {
    date: '2 Nov 2026',
    changes: [
      {
        title: 'Thera and Turnur views: every hole detail on the lines',
        text: 'In the region map\'s "Go to Thera" / "Go to Turnur" view, each line now looks like a wormhole map connection: grey, purple under 4 hours left, pink under 1 hour. On each line sit the signature in Thera (or Turnur), the size box (S, M, L, H in the wormhole map\'s colours) and the hours left (e.g. "8H", in the wormhole map\'s time colours). Hover a line or a box for both signatures, the wormhole type, the biggest ship, the exact time left with its end time, how long ago it was found, and whether the hole is on our own map too. Lines now bend round the boxes instead of passing behind them, and keep off each other. Every box shows "Kills N" (click the number for zKillboard), the boxes are taller with the signature in that system and the size on a third line, the Thera / Turnur box in the middle is bigger, and everything is spread out more. When one system has two holes to Thera, its box and line say "2 holes" and the hover lists both. The details come from EVE Scout (Signal Cartel), read about once a minute while the map is open.',
      },
      {
        title: 'Even nebula pictures behind k-space cards',
        text: 'The faction nebula pictures behind high-sec and low-sec cards (Amarr, Caldari, Gallente, Minmatar) no longer go from bright on top to dark underneath. They are now even from top to bottom, a little more colourful, and the dark gaps are a dark shade of the faction colour instead of grey. Only on the Ariadne Light and Ariadne Dark themes; "Nebula background strength" in Appearance still sets how strong they show.',
      },
      {
        title: 'Region map: gate lines always leave from their foot',
        text: 'On the region map, a gate line that bends now always comes straight out of the grey half-circle foot on its box, even with the purple outline on, instead of sliding along the box edge and seeming to start beside its foot. When wormhole half cards fill the gaps between boxes, a line that finds no clear way now squeezes through closer to the boxes instead of running hidden behind a box.',
      },
      {
        title: 'Wormhole map: who holds each null-sec system',
        text: 'On the wormhole map, every null-sec card now shows who holds the system, like the region map\'s Sovereignty: the alliance logo in the bottom-left corner (as tall as the bottom two lines) and its [TICKER] next to it. NPC null-sec shows the NPC faction\'s logo and "(NPC)". Hover the logo or ticker for the name, how many systems they hold in all of EVE, the executor, the holding corporation and when they were founded. The data comes from EVE about once an hour; after a server restart it appears after about 3 minutes. High-sec, low-sec and wormhole cards are unchanged. The "Follow character" hover tip now starts with "Good for Roams & Travel".',
      },
      {
        title: 'People icon moved to the bottom-right corner of the cards',
        text: 'On the wormhole map, the people icon (how many pilots are in a system) now sits a little bigger in the bottom-right corner of each card, under "Kills". It is gold when one of your own characters is there, and now green when only other people are. The second line of the card (region name or "Home") also sits a touch higher.',
      },
      {
        title: '"Follow character" in the top bar, on both maps',
        text: 'Just left of your character portraits at the top of the page there is now a "Follow character" tick box with a list of your online characters next to it (your main first, with the system each is in). Pick the character to follow and tick the box. On the region map the map follows that character from system to system, with the region jump animation when they gate into the next region. When they jump from k-space into a wormhole, you are taken back to the wormhole map, with a crosshair on their system. On the wormhole map, each wormhole they jump into gets a crosshair (the map doesn\'t zoom), and when they jump out into k-space the region map opens on their system. If the character logs off, Follow character stops by itself. Untick it while you are scanning or bookmarking, and the map stays where it is. The list is greyed out while the box is unticked. While the region map is open, the "Purple outline" tick box sits up there too.',
      },
      {
        title: 'Clicking a character portrait no longer zooms in',
        text: 'Clicking one of your character portraits in the top bar used to zoom the wormhole map right in on that character\'s system. Now it just shows you where the character is: a crosshair on their system, on the wormhole map if they are in a wormhole (no zoom), or on the region map if they are in k-space. With "Follow character" ticked, clicking a portrait also makes that character the one you follow.',
      },
      {
        title: 'Region map controls moved down a little',
        text: 'The controls at the top of the region map now start just under the top bar, so your character portraits are no longer covered.',
      },
      {
        title: 'Region map: gate lines no longer hide behind systems',
        text: "On the region map, a gate line that used to run straight behind another system's box (so you couldn't tell where it went) now bends smoothly around it. Lines also keep off each other: they no longer lie on top of one another, they cross as few other lines as possible, two lines going into the same system don't cross just before they reach it, and long lines that wind between the systems keep to the middle of the gaps, each in its own lane. The dashed lines from the half wormhole cards follow the same rules, and the red or blue route line follows the bent lines. Lines that were already clear stay straight.",
      },
      {
        title: 'Into the region map looks smoother',
        text: 'When you go from the wormhole map into the region map ("Go to region map" in the right-click menu, or a system in the "Region map" button\'s list), the region map now starts with an exact copy of the wormhole map\'s card on top of the system\'s box. It stays for a moment, then fades slowly into the normal region box while the region map zooms out. The card also no longer jumps up or down at the moment the two maps switch, in either direction.',
      },
      {
        title: 'Region map: Purple outline tick box',
        text: 'While the region map is open, the top bar (next to "Follow character") has a tick box, "Purple outline". Untick it to hide the purple outline on the system the map is focused on (the system you arrived at, your own system with Follow me, or the system you picked in the search box). Hover the tick box for the full list. Remembered in your browser.',
      },
    ],
  },
  {
    date: '1 Nov 2026',
    changes: [
      {
        title: 'Smoother switch between the two maps',
        text: 'Going from the wormhole map into the region map no longer shows a dark "Loading the region map…" screen for a moment, and going back to the wormhole map no longer sometimes flashes the wormhole map at its old zoom for one frame.',
      },
      {
        title: 'Region map: back to the wormhole map looks smoother',
        text: "When you click a half wormhole card on the region map to go back to the wormhole map, the card now turns into the real card while it zooms in: the dashed edge fades into the real card's border, fill, words and icons, exactly as the wormhole map shows it (with your own Appearance settings). At the switch to the wormhole map nothing jumps any more.",
      },
      {
        title: 'Region map: Thera and Turnur view',
        text: 'Click a Thera or Turnur half card on the region map (or right-click it and pick "Go to Thera" / "Go to Turnur") and the map zooms into a special view: Thera (or Turnur) in the middle, and every system it has a public hole to round it, high-sec first, then low-sec, null-sec and wormhole systems, each with its region and the biggest ship that fits. A red line and "<2h" mean less than 2 hours left. Click a k-space box there to go to its own region map. "Thera" and "Turnur" are also in the region map\'s search box and in the "Region map" button\'s list, and Turnur\'s own box in Metropolis has "Go to Turnur" in its right-click menu. "Previous region" takes you back. The holes come from EVE Scout, checked every minute. Shift + click any box there to blip it.',
      },
      {
        title: 'Region map: dashed = click to go there',
        text: "Everything on the region map with a dashed edge now takes you somewhere with a normal click: a neighbour region's system, a half wormhole card (back to the wormhole map, as the right-click menu does too), a Thera or Turnur card, and the systems round Thera. The one you click turns solid straight away and, for half cards, widens into a full box while the map zooms in.",
      },
      {
        title: 'Region map: Thera and Turnur holes',
        text: 'Under the Additional Info box on the region map there is a new tick box, "Show Thera + Turnur holes". Ticked, every k-space system in the region that has a public wormhole to Thera or Turnur gets a half card beside its box (dashed edge, "EVE Scout" above it): Thera cards show the biggest ship size, Turnur cards its security. Hover a card for the details, including a red warning when the hole has less than 2 hours left. The holes come from EVE Scout (Signal Cartel\'s public Thera and Turnur scanning), checked every minute. A route through Thera or Turnur now shows its cards even with the tick box off, and the route line goes into the card and out of the card on the other side, instead of looking as if the two systems were joined. Remembered in your browser.',
      },
    ],
  },
  {
    date: '31 Oct 2026',
    changes: [
      {
        title: 'Region map: Animation speed slider',
        text: 'Next to "Smooth movement" at the top of the region map there is now an "Animation speed" slider, from 0.5x (twice as slow) to 3x (three times as fast). It speeds up or slows down every glide and zoom: moving between regions, the jumps between the wormhole map and the region map (both ways), and the region map\'s own glides (centre on entry system, Show my area, Centre on me, Follow me). Remembered in your browser.',
      },
      {
        title: 'Search lists: no unreachable regions',
        text: 'The search lists (the "Region map" button\'s list and the region map\'s own search box) no longer offer A821-A, J7HZ-F and UUA-F4 — the Jove regions nobody but CCP can get into.',
      },
      {
        title: 'Wormhole map: "Region map" button',
        text: 'At the top of the wormhole map, left of Undo / Redo, there is now a "Region map" button, so you don\'t have to right-click a k-space system first. If your main pilot is in k-space, it opens the region map on his system. Otherwise a list drops down: at the top, every k-space system joined to Home by wormholes (a thin line runs from each name to its box on the map, and hovering a name makes it stand out in purple); pick one and the map zooms into it and on into the region map. Below that, every region, and you can type any region or system name.',
      },
      {
        title: 'Wormhole map: bigger zoom into the region map',
        text: 'When you go from the wormhole map into the region map (the "Region map" button, or right-click a k-space system and "Go to region map"), the wormhole map now zooms in further, so the jump looks the same size as moving between regions on the region map.',
      },
      {
        title: 'Region map: new Cutoff slider, thicker busy bands',
        text: 'Next to Contrast there is now a Cutoff slider: systems below its number get no amber band at all, so only the really busy ones stand out; above it the band still grows with the number, and Contrast still bends how fast. Far left (0) works as before. Both sliders are a bit longer for finer control, and the amber bands of the busiest systems are 1.5 times thicker. When you open the region map, Contrast starts fully right and Cutoff at 0; after that they stay where you put them as you move between regions.',
      },
      {
        title: 'Region map: smoother way back to the wormhole map',
        text: 'Right-click a half wormhole card and pick "Go to wormhole map": while the view zooms in, the half card now grows into a full system card, so it turns smoothly into the same system on the wormhole map.',
      },
      {
        title: 'Region map: who holds sovereignty',
        text: 'Additional Info has a new choice, "Sovereignty": every null-sec system box shows the logo and ticker of the alliance that holds it (NPC null-sec shows the NPC faction\'s logo with "(NPC)"). Hover a logo to see the full name, how many systems they hold in all of EVE and in this region, their executor corporation, the holding corporation in that system and when they were founded. From EVE, about once an hour (just after the map server restarts, the logos take a few minutes to appear).',
      },
      {
        title: 'Region map: gate "feet" and amber bands',
        text: 'Where a gate line meets a system box there is now a small grey half-circle just outside the box edge, like the feet on the wormhole map, and the gate line runs into the middle of it. They never cover the system name. The amber bands round busy systems now sit underneath the gate lines and the half-circles.',
      },
      {
        title: 'Region map: clearer system boxes',
        text: 'Each box now shows only the one thing you picked under Additional Info, as a big number with a small word after it (for example 340 jumps), with the small "Kills N" always on the right. System names are bigger and easier to read zoomed out. Additional Info is one choice at a time: Jumps, Kills, Rats, Friends, Sovereignty or Nothing; the Contrast slider is greyed out for Sovereignty and Nothing.',
      },
      {
        title: 'Region map: neighbouring region colours no longer mix',
        text: "The soft coloured areas round neighbouring regions now stop halfway between their systems and the next region's systems, so two colours never overlap into a muddy mix and each region has a clear edge.",
      },
      {
        title: 'Region map: the Kassigainen to Pakhshi gate now shows on both maps',
        text: 'The newer gate between Kassigainen (The Citadel) and Pakhshi (Genesis) was missing its neighbour box, so a route through it seemed to stop at Pakhshi. The Genesis map now shows a Kassigainen box (above Tolle) and The Citadel map shows a Pakhshi box (left of Kassigainen), each with its gate line, and routes through that gate draw all the way.',
      },
    ],
  },
  {
    date: '30 Oct 2026',
    changes: [
      {
        title: 'Region map: "Entering" title when you jump into a region',
        text: 'During a gate jump into a region (clicking a neighbouring region\'s box, or "Go to region map" from the wormhole map), the region\'s name shows big in the middle of the screen with "Entering" above it. It fades away as the map settles. Clicks go straight through it, and grabbing the map removes it at once. With "Smooth movement" unticked there is no title.',
      },
      {
        title: 'Wormhole map and region map: the "gate jump" between them',
        text: 'Right-click a k-space system on the wormhole map → "Go to region map": the wormhole map glides that system to the middle, zooms in on it, and the region map takes over on the same system and zooms out to show the whole region. On the way back (right-click a half wormhole card → "Go to wormhole map") it plays the other way round and the wormhole map ends exactly where you left it. "Back to wormhole map" and Esc also bring you back exactly where you were. Untick "Smooth movement" on the region map to go straight there instead.',
      },
      {
        title: 'Region map: boxes a little taller',
        text: 'The region map boxes (and the half wormhole cards) are now the same shape as the boxes on the wormhole map, so the system is exactly the same size on screen when one map swaps to the other.',
      },
      {
        title: 'Region map: a "gate jump" into the next region',
        text: 'Click a box of a neighbouring region on the region map: the map glides that box to the middle of the screen, zooms right in on it, and the new region then zooms out round the same system, as if you had jumped through the gate. Untick "Smooth movement" to go straight there instead.',
      },
      {
        title: 'Region map: "Follow me" no longer pulls you away when you open another region',
        text: 'With "Follow me" ticked, opening the region map on a region your pilot is not in now stays on that region, so you can look around. The map moves to your pilot on their next jump, or straight away when you tick "Follow me".',
      },
      {
        title: 'Rally labels: wormhole class in colour, "Meet in", Home Hole',
        text: 'A wormhole system on a rally label now shows its class in the class colour and its J number in grey, for example "Meet in C3 J123456". The second line of a rally with your own message now also says "Meet in …". On a half wormhole card the line naming the k-space system now reads "(Home Hole is in …)".',
      },
      {
        title: 'Region map: "Rally at" for a half wormhole card',
        text: 'Right-click a half wormhole card on the region map → "Ping: RALLY…": the window now also has a "Rally at" list, like the wormhole map\'s Ping: RALLY window (whole system, a wormhole, a signature or a structure). The label then says where, for example "at the C3 J654321 WH", and on the wormhole map the green rings close in on that wormhole or structure.',
      },
    ],
  },
  {
    date: '29 Oct 2026',
    changes: [
      {
        title: 'Region map: a rally on a half wormhole card says which k-space system it is in',
        text: 'When a rally is set on a wormhole system that shows as a half card on the region map, its label now has a line "(Home Hole is in …)" naming the k-space system next to that card. Click the blue name to set it as your destination in EVE.',
      },
      {
        title: 'Region map: "Previous region" button',
        text: 'After you move to another region on the region map (by clicking a neighbouring region\'s system, with the "Go to region or system…" box or from the Rallies list), a "Previous region: …" button appears next to "Back to wormhole map". Each click steps back one region, like a browser\'s Back button, to the same zoom and spot you left.',
      },
      {
        title: 'Region map: the rally label says where to meet',
        text: 'When a wormhole map rally was set on a wormhole, a signature or a structure ("Rally at" in the Ping: RALLY window), the region map label now says that too, like the wormhole map label: for example "at the C3 J654321 WH", "at the ABC-123 …" or "at the [F] Home Fort".',
      },
      {
        title: 'Cancel the wormhole map rally from the region map',
        text: 'On the region map, the rally made on the wormhole map can now be cancelled like any other: with the cross in the "Rallies" list, or right-click the system → "Cancel: RALLY by …". It is gone from both maps.',
      },
      {
        title: 'Every rally label looks the same',
        text: 'The wormhole map rally label is now the same cream note with a dashed edge as the region map rallies, and its last line says who made it, how long ago and how long is left.',
      },
      {
        title: 'Every rally is green',
        text: 'Rallies are now green everywhere, on the wormhole map and the region map: the shrinking rings, the outline, the stripes, the label and the "Rally at" choice in the Ping: RALLY window. Orange is now only the Additional Info outline.',
      },
      {
        title: 'All meeting points are now called rallies',
        text: 'The region map uses Wanderer\'s own words now: right-click a system → "Ping: RALLY…", and "Cancel: RALLY by …" to remove one. The list at the top right is called "Rallies" and shows the wormhole map rally as well as the region map ones.',
      },
      {
        title: 'One rally per pilot',
        text: 'Each pilot can now have only one rally at a time: making a rally on the wormhole map removes your own region map rally, and making a region map rally removes your own wormhole map rally.',
      },
      {
        title: 'Region map: the rally shows there too',
        text: 'A rally made on the wormhole map now also shows on the region map, in green: on the system box when that system is in the region, and on any half wormhole card for that system. Same look as a region map rally (rings, outline, stripes and a label with the message and who made it).',
      },
      {
        title: 'Region map rallies show on the wormhole map too',
        text: 'A rally made on the region map now also shows on the wormhole map when that system is on it, wormhole or k-space: green rings shrinking onto its card, a green outline and stripes, and a label with the message, who made it and how long is left. So a fleet commander on the region map can set a rally on a wormhole system and everyone on the wormhole map sees where to meet. A new rally also shows a short green note at the top right.',
      },
      {
        title: 'Region map: the route starts at the half wormhole card',
        text: 'When your route goes out of wormhole space through a half card, the route line now starts at that card, with an arrow into the first k-space system (or ends at the card when the route goes into the wormhole). The half card also gets the red or blue route border.',
      },
      {
        title: 'Region map: half wormhole cards use the right-click menu',
        text: 'Clicking a half wormhole card no longer jumps back to the wormhole map. Right-click it instead: "Go to wormhole map" is at the top. Under it you can set a rally on the wormhole system itself ("Ping: RALLY…", shown on the card with green stripes and rings). To plan a route to or set a rally on the k-space system next to it, right-click that system\'s own box. The wormhole map\'s "Zoom to map" is now called "Go to region map".',
      },
      {
        title: 'Ping and rally rings no longer cover other systems',
        text: "The shrinking rings of a region map ping and of a wormhole map rally now pass behind every other system box and half card, so they never hide another system's name or numbers. On the pinged system itself the rings still show, so you can see them close in on the wormhole, structure or gate, and that system's own text stays readable on top of them.",
      },
      {
        title: 'Blips: click again to make them last longer',
        text: 'A blip now lasts 5 seconds. Shift + click a system you are still blipping and it lasts 5 seconds longer each time, without a new number (6 clicks is about 30 seconds); the seconds left show in small purple text above the number and count down in 5-second steps (30s, 25s, 20s …). Works on both the wormhole map and the region map. Each system goes when its own time runs out. A single blipped system has no number; the numbers 1, 2, 3 only show once you blip a second system (the first one then gets its 1).',
      },
      {
        title: 'Wormhole map: quick blips too (hold Shift and click)',
        text: 'Blips now work on the wormhole map as well, with every map look. Hold Shift (crosshair pointer and a purple "Blip mode" note), then click a system: everyone on this map sees the purple splash, your pilot\'s name and the number. A system that is on both the wormhole map and the region map shows the blip on both, and a quick series counts on across both maps. Shift + click only blips: it does not select or move the system.',
      },
      {
        title: 'Region map: quick blips (hold Shift and click)',
        text: 'On the region map, hold Shift: the pointer turns into a crosshair and a purple "Blip mode" note shows. Shift + click a system and everyone on this map who has that region map open sees a purple splash on it for a few seconds, with your pilot\'s name under it and a small number. Click several systems quickly and they are numbered 1, 2, 3 so an FC can show a plan ("we arrive here, go through here, wait here"); they all stay until a few seconds after the last click, then go together. Nothing is kept.',
      },
      {
        title: 'Region map pings are now green',
        text: "A pinged system now gets green stripes and a green outline just outside its box, so it can't be mixed up with the orange Additional Info outline, and the box keeps its own security colour.",
      },
    ],
  },
  {
    date: '28 Oct 2026',
    changes: [
      {
        title: 'Region map: pings ("Meet at Hek gate")',
        text: 'For roams out of wormhole space. On the region map, right-click a system and choose "Ping: Meet here…". In the window pick where to meet ("Meet in …", "Meet at … gate", or write your own message) and how long the ping lasts (1 to 60 minutes, 10 is the default), then click Ping. Everyone on this map who has the region map open sees it, in the same look as a rally on the wormhole map: stripes on the system, green rings shrinking onto the system (or onto its gate), and a label in a free spot nearby, joined by a dotted line, with the message, the system, who sent it and how long is left. Click a blue system name in the label to set it as your destination in EVE. The "Pings" list at the top right shows every ping in any region; click one to go there, or click the cross to remove it. Each pilot has one ping at a time (a new one replaces the old one). The wormhole map is not changed.',
      },
    ],
  },
  {
    date: '20 Oct 2026',
    changes: [
      {
        title: 'Wormhole map: jumps to the nearest trade hubs',
        text: 'Every high-sec, low-sec and null-sec system on the map now shows its two nearest trade hubs (Jita, Amarr, Dodixie, Rens or Hek) on its third line, for example "Amarr 1J, Jita 7J". Counted along the safest route by stargates from that system, and only hubs within 15 jumps. Nothing is shown when no hub is that close. Hover over the line to see what it means.',
      },
      {
        title: "Wormhole map: gold outline for your pilots' locations is now a choice",
        text: 'Systems where one of your pilots is no longer get the thick gold outline unless you want it, like Wanderer\'s own map (the pilot count on the box is still coloured). To turn it on: Map settings, Appearance, System boxes, tick "Your pilots\' locations: gold outline".',
      },
      {
        title: 'Wormhole map: new look for the selected system',
        text: 'The system you have selected now gets a bigger purple glow, instead of a blue outline that looked like high-sec. You can change it in Map settings, Appearance, System boxes: "Selected system: colour" (click a square: the outline and glow change together), "Selected system: coloured outline" (tick it for an outline in the same colour as well) and "Selected system: glow strength" (50% is the old small glow, 100% is the new default). While you change these, every system shows the look for 2 seconds so you can see it.',
      },
    ],
  },
  {
    date: '19 Oct 2026',
    changes: [
      {
        title: 'Wormhole map: kill numbers now always mean the last hour',
        text: 'The Kills number on each system card now always counts kills in that system in the last hour, and it counts down by itself: a kill drops off one hour after it happened, even when nothing else happens on the map. Hover over the number to see those kills (click one to open it on zKillboard). Before, the number could show roughly a whole day of kills when the page had just opened, and an old kill could stay on a card long after the hour was over.',
      },
      {
        title: 'Region map: wormhole cards keep off the gate lines',
        text: 'A half wormhole card no longer sits on top of a gate line. If the line runs straight out of the side where the card goes, the card moves a little up or down (or left or right) so the line stays visible beside it, or it goes to another side. Nearby systems are still only nudged aside when there is no free spot.',
      },
      {
        title: 'Region map and wormhole map: one crosshair look',
        text: 'The orange crosshair that shows you a system is now the same box-shaped one everywhere: after picking a system in the search box, when the region map opens, after "Highlight systems with known wormholes", and on the wormhole map after clicking a half wormhole card. It shrinks onto the system box and then fades.',
      },
      {
        title: 'Wormhole map: structure icons in order of importance',
        text: 'The structure icons on each system box now always come in the same order: Fortizar first, then Astrahus, Raitaru, Athanor, then Keepstar, Sotiyo, Azbel, Tatara and Metenox moon drill. Two of the same type go in alphabetical order by name. Structures watched by the same \'eyes\' still sit side by side. The "Rally at" list in the Ping: RALLY window uses the same order.',
      },
      {
        title: 'Region map: "Smooth movement" tick box',
        text: 'A "Smooth movement" tick box has been added next to the Zoom slider. On (default), the map glides smoothly between views; off, it jumps straight to the new view. Switch it off if the glide looks jerky on your computer. Remembered in each browser.',
      },
      {
        title: 'Region map: which EVE autopilot setting routes work with',
        text: '"Set route in EVE" works whether your EVE autopilot is set to "Prefer Shorter" or "Prefer Safer": the map adds extra waypoints wherever its route turns away from either of those. If your autopilot is set to "Prefer Less Secure", EVE may fly a different way between the waypoints. Hover "Set route in EVE" to see this again.',
      },
      {
        title: 'Region map: "Show whole region" button',
        text: 'Whenever the whole region is not on the screen (after moving or zooming the map, "Centre on me", "Show my area" or the search box) a "Show whole region" button appears just left of "Centre on me". Click it to fit the whole region on the screen again. "Centre on me" now always stays "Centre on me".',
      },
      {
        title: 'Region map: see where you came in',
        text: 'Click a system in a neighbouring region: that region opens and an orange box-shaped crosshair shrinks onto the system you clicked.',
      },
      {
        title: 'Region map: closer "My area zoom level"',
        text: 'The "My area zoom level" slider (shown after "Show my area") now goes half as far out: the right end is where the middle used to be. Your old setting is kept, so it looks the same as before.',
      },
      {
        title: 'Region map: quick links show which pilot',
        text: 'Hover a quick link to see which pilot the route will be planned for (shown in blue). Left-click plans it for that pilot; right-click lets you choose a different pilot.',
      },
      {
        title: 'Region map: tidier route controls',
        text: 'The old route box and route list are gone: everything is in the route strip on the left now. "Set route in EVE" is green, with a "Clear" button next to it to drop a planned route before anything is sent to EVE. Once the route is set in EVE, "Current route in EVE is shortest" (red) or "safest" (blue) shows next to "Cancel route". If you then tick or untick "Show shortest" so the strip shows the other route, a green "Update route" button sends that route to EVE instead.',
      },
      {
        title: 'Region map: route systems have a red or blue border',
        text: 'Systems on the planned route get a thin red (shortest) or blue (safest) border just inside the box, instead of the dotted rings. The amber band for busy systems stays exactly the same size, so route systems never look busier than they are.',
      },
      {
        title: 'Region map: clearer controls',
        text: 'The Jumps / Kills / Rats box now starts with "Additional Info:" and has a stronger outline, and so does the "go to region or system" search box. The Contrast slider starts fully right (only the busiest systems stand out) every time the region map opens and whenever you tick a different box.',
      },
      {
        title: 'Region map: new route strip, also from a wormhole',
        text: 'Right-click a system on the region map and pick "Plan route here" (this now works for your pilots in wormholes too). A strip down the left side shows the whole route, worked out by Wanderer\'s own route finder through our wormhole chain, using the settings of your Wanderer Routes window. Each row shows Wanderer\'s shape (square = k-space, circle = wormhole, triangle = Pochven or Triglavian) in the security or wormhole class colour (hover the shape to see what it means), the system name, and the kills in the last hour. Click a kills number to open that system on zKillboard; "Total kills on route" is at the bottom. Tick or untick the red "Show shortest" to switch between the shortest and the safest route. The route is drawn on the map as a solid red (shortest) or blue (safest) line.',
      },
      {
        title: 'Region map: "Set route in EVE" and "Cancel route"',
        text: '"Set route in EVE" at the bottom of the route strip sends the route to EVE as waypoints, only the gate parts, because EVE\'s autopilot can\'t fly through wormholes (you jump those yourself). If the route goes through low-sec or null-sec, a warning asks first, unless "Skip low-sec / null-sec warning" is ticked. Now and then EVE may fly a slightly different way between two waypoints (rare). After sending, the button becomes "Cancel route", which removes the route and clears it in EVE (not possible while you are in a wormhole: then clear it in the game).',
      },
      {
        title: 'Region map: User routes quick links',
        text: 'A small box at the top left (it moves just right of the route strip while a route is planned) lists Jita, Amarr and the systems in your Wanderer User Routes window, one under another. Click one to plan a route there. Right-click one for the same menu as a system on the map: "Plan route here" (choose the pilot) and "Open on zKillboard".',
      },
      {
        title: 'Region map: which pilot a route is for',
        text: 'Right-click a system (on the map or in the quick links) and pick "Plan route here": with one of your pilots online it is for that pilot; with two or more online you choose the pilot from a small list. Left-click a quick link: if a route is already planned it stays with that route\'s pilot; otherwise it uses the pilot you picked last time (remembered in your browser); if that pilot is offline and only one of your pilots is online, that one is used; with two or more online, the list of your pilots pops up so you can choose.',
      },
    ],
  },
  {
    date: '18 Oct 2026',
    changes: [
      {
        title: 'Region map: "Clear route" also clears the route in EVE',
        text: 'If you set a route in EVE from the region map, the "Clear route" button now clears it in the game too, not just the lines on the map. (EVE does not let apps clear a route directly, so it sets your destination to the system you are in, which leaves nothing to fly to.) If you only planned the route and never set it in EVE, your EVE destination is left alone.',
      },
      {
        title: 'Region map: new layout of the controls',
        text: 'The top of the region map now has two centred lines. Line 1: "Back to wormhole map" and the map buttons. Line 2: the region name (bigger) with the search box, then the Jumps / Kills / Rats box. A planned route\'s box sits on the left under the buttons, with the route list below it, and nothing at the top moves when it appears.',
      },
      {
        title: 'Region map: "Plan route here" instead of Set Destination',
        text: 'Right-clicking a system on the region map now offers "Plan route here" (pick the pilot if several of yours are in k-space). It only draws the red and blue routes and sets nothing in EVE. The route box at the top then moves down a little, grows and glows, and says "Pick one of the routes above to set the destination in EVE". Click one of them to set that route in EVE (with the low-sec / null-sec warning if it leaves high-sec). Tick "Skip low-sec / null-sec warning" in the route box to switch the warning off (remembered in your browser). This way nothing reaches EVE without the safety check. On the wormhole map, Wanderer\'s own Waypoint menu is unchanged.',
      },
      {
        title: 'Region map: pilots icon on the Friends number',
        text: 'The gold Friends number on a region map system box now has the same little pilots icon as on the wormhole map, so it is easier to spot.',
      },
      {
        title: 'Region map: route list down the left side',
        text: 'After you create a route in EVE with "Set shortest route" or "Set safest route" in the route box of the region map, every system on that route is listed down the left side in small text, in its security colour, with the number of kills in the last hour next to it (red when there were kills; hover it for ships and pods). ▸ marks where your pilot is now, + marks the waypoints set in EVE, and the destination is in bold. The list updates as you jump, and goes away when you arrive, press "Clear route" or set a new destination.',
      },
      {
        title: 'Region map: warning before a route through low-sec or null-sec',
        text: 'When you click "Set shortest route" or "Set safest route" in the region map\'s route box and that route goes through low-sec or null-sec, a big warning now appears in the middle of the screen first. It lists those systems in their security colours, and says if even the safest route leaves high-sec, if the safest route would stay in high-sec, or if the destination itself is low-sec or null-sec. Nothing is set in EVE until you click "Create route"; "Cancel", Esc or a click outside the box cancels it. An all-high-sec route is still created straight away.',
      },
      {
        title: 'New: wormhole cards on the region map',
        text: 'On the region map, every k-space system that has a wormhole connection on our map now has a small half card beside it, joined by a dashed line. The card shows the wormhole\'s class and J-number (for a wormhole into another k-space system it shows that system\'s name and security). Short dotted lines on its far side show the chain goes on (one per further connection). "To Home" above the card means that chain connects through to our Home system. Click the card to go back to the wormhole map: a shrinking orange crosshair shows you that wormhole system (the map only moves if it was off-screen). Right-click the card to plan a route to the k-space system next to it. Several wormholes on one system stack up on the same side; the card goes on the side with the most free room, and nearby systems are nudged aside only if needed. Press "Highlight systems with known wormholes" at the top to put the crosshair on every system in the region that has a wormhole card. Also new: opening the region map with "Zoom to map" shows the crosshair on the system you came from.',
      },
      {
        title: 'Region map: tidier controls',
        text: 'Short messages (like "None of your pilots is online") now pop up in the middle of the screen for a second, so the buttons at the top no longer jump about. The Jumps / Kills / Rats / Friends / Nothing box stays put, with the "how old are the numbers" note just to its right. Choosing a different number always puts the Contrast slider fully right. After "Show my area", "Centre on me" is greyed out until you move the map or press "Back to whole region". The "Area size" slider is now called "My area zoom level".',
      },
      {
        title: 'New: search box on the region map',
        text: 'At the top of the region map, type a region or system name in the "Go to region or system…" box and pick it from the list: the map moves there (a system is put in the middle, outlined in purple, with a short orange crosshair so you can spot it). Click the empty box to see all regions A–Z. The arrow keys and Enter work too. It only moves the map — to plan a route, right-click the system.',
      },
      {
        title: 'New: route lines on the region map',
        text: 'Right-click a system on the region map and choose "Plan route here": the region map draws two routes from your pilot to it (nothing is set in EVE yet). Red dotted = the shortest route (fewest jumps). Blue dotted = the safest route (stays in high-sec when it can). Where both routes use the same systems, the line is red and blue stripes. Small arrows on the lines show which way the route goes, so you can see where the two routes split. The systems on a route get a dotted outline in the same colour. The top of the map says how long each route is and how many low-sec / null-sec systems it goes through. Click "Set shortest route" or "Set safest route" there to set that route in EVE: it sets a few waypoints (where that route turns away from the other one, plus the destination), and EVE fills in the rest with your own route setting. Hover them to see which waypoints will be set. Next to each route, "Kills" says how many player ships and pods died along it in the last hour; hover the number for a list of those systems in their security colours. The route disappears when your pilot arrives, or press "Clear route". Only you see your own route. Note: EVE does not let apps read a destination you set inside the game, so only routes planned on the region map show up.',
      },
      {
        title: 'Region map: dots show real gate connections',
        text: 'On the region map, a small dot now sits where a gate line really joins a system box. Some lines pass behind a system on their way somewhere else — if there is no dot where the line touches the box, that system is NOT connected by that gate.',
      },
      {
        title: 'New: numbers on the region map',
        text: 'Each system box on the region map now shows numbers. At the top of the map, tick one of Jumps / Kills / Rats / Friends / Nothing to choose what the big number is — only one at a time (Nothing = no number and no amber bands). Kills are LIVE from zKillboard (the last 60 minutes, within seconds), and the Kills number is a link — click it to open that system on zKillboard in a new tab. Jumps and Rats are EVE\'s latest hourly numbers; the small text at the top says the exact hour they cover (your PC time). Friends (our own tracked pilots, online right now) are always shown as a gold number on every box, whichever tick box is on; hover the box to see their names. The busiest systems on the screen get a thick amber band around them (not inside the box). A "Contrast" slider changes how strongly the busy systems stand out, and shows the quietest and busiest numbers at its two ends. Neighbouring regions sit on soft coloured zones so you can tell them apart. The system you came from is outlined in purple.',
      },
      {
        title: 'New: region map controls (zoom, follow me, set destination)',
        text: 'A zoom slider at the top of the region map works alongside the mouse wheel. "Centre on me" jumps the map to one of your pilots (several online → cycles through them). "Show my area" zooms in on that pilot — the "My area zoom level" slider (shown while you are in that mode) sets how close; the same button then reads "Back to whole region" to zoom back out. Tick "Follow me" to have the map follow your pilot automatically when they jump system (off by default). "Centre on entry system when the region changes" is on by default: whenever you open a new region, the system you came from goes in the middle. Right-click any system on the region map to plan a route there, or to open it on zKillboard.',
      },
      {
        title: 'New: region map for k-space (dotlan style)',
        text: 'Right-click a k-space system (high-sec, low-sec or null-sec) and choose "Zoom to map". The wormhole map is swapped for a dotlan-style map of that system\'s region. Systems in neighbouring regions are drawn round the edge with a dashed outline \u2014 click one to open its region. Drag with either mouse button to move the map, use the mouse wheel to zoom. Press "Back to wormhole map" or Esc to return. It is a view only: nothing on it can be changed, and it is the same for everyone.',
      },
    ],
  },
  {
    date: '17 Oct 2026',
    changes: [
      {
        title: 'Easier to read: Map settings',
        text: "The group headings in Map settings \u2192 Appearance are now gold (darker gold on Ariadne Light). In this What's new list the titles take less room, so the explanations are easier to read. The 'eyes' names never have a background box behind them now, so the \"Names: background see-through\" slider is gone.",
      },
      {
        title: 'New: Undo / Redo for structures',
        text: "Adding, editing or deleting a structure in the Structures window can now be undone with the Undo button at the top of the map, or Ctrl+Z (Redo: Ctrl+Y). A deleted structure comes back with its bubble and 'eyes'. If someone else changed the structure in the meantime, it is left as they left it and you are told so. The Structures window also updates by itself now when anyone changes that system's structures.",
      },
      {
        title: 'Where to mark a system as HOME',
        text: 'A home system (the bigger, rounded, green box) is not set from the Status menu any more \u2014 it has its own tick box. Right-click the system, and at the TOP of the menu click the small pencil-in-a-square icon on the right (its hover text says "Edit system name and description"). The window that opens has a "Home system" tick box near the bottom. Tick it and press Save. Home is shared with everyone on the map, several systems can be home, and a home system can still have a status (Dangerous, Friendly\u2026) at the same time. How big, round and what colour home boxes are is up to you, in Map settings \u2192 Appearance \u2192 Home system. "Home" is no longer in the Status menu, and a system that was made home the old way (Status \u2192 Home) now keeps its home look when someone gives it another status.',
      },
      {
        title: 'Fixed: a system put back on the map now shows its structure icons straight away',
        text: 'When a system with structures was added back to the map, its structure icons (F, A and so on) only appeared after a page refresh. They now show straight away, no page refresh needed.',
      },
      {
        title: 'Fixed: Undo no longer pops up "Select signature to link" in your other windows',
        text: 'When Undo put back a deleted connection, the "Select signature to link" window could pop up in any other browser window where you are logged in to the map. It no longer does. Connections made by jumping through a wormhole still ask as before.',
      },
      {
        title: "New: one 'eyes' icon per grid of structures",
        text: "Structures on the same grid now share ONE 'eyes' icon, with a dotted line to each structure, instead of a separate eye for every structure. The rules: (1) One 'eyes' icon per grid, not per structure. (2) A pilot who watches more than one structure puts them on one grid. (3) A pilot adding 'eyes' on a structure that is on a grid is saved on every structure on that grid, because anyone on the grid can see them all. (4) Removing 'eyes' from one structure on a grid removes that pilot from the whole grid. (5) A grid is forgotten when nobody watches it any more (the last pilot removed or logged off). (6) The eye sits under the system box, centred under its grid's structures; several grids means several eyes in a row. (7) Structures on the same grid are moved side by side in the system box; their bubbles and 'eyes' move with them. (8) Hover over the eye to see which structures it watches and who is watching. (9) A new eye pops in and blinks, a removed eye blinks then fades; when a structure joins a grid, only its new dotted line blinks in. (10) Right-click a structure as before to add or remove 'eyes'. If a structure was added to the wrong grid by mistake, right-click it and pick 'Remove from grid': all 'eyes' come off that one structure, and the rest of the grid keeps its eye. (11) 'eyes' on connection ends are not changed.",
      },
      {
        title: "New: 'eyes' and bubbles blink when they come and go",
        text: "When 'eyes' or a bubble is added (on a connection end or a structure), it now blinks a few times so you notice it. When it is removed — by someone, or automatically when the pilot leaves the system or logs off — it blinks a few times and then fades out over 5 seconds instead of vanishing at once. Hover over it while it fades to see who was watching. If one pilot leaves an eye that others are still on, the eye blinks and that pilot's name fades on its own. This happens only in your own browser; it adds nothing to the server.",
      },
      {
        title: 'Fixed: IMM changing back to 24H by itself',
        text: "A connection marked IMM could change back to 24H a few minutes later, because the map's automatic lifetime check did not know IMM. IMM now stays until someone changes it.",
      },
      {
        title: 'New: "max time left" on connections',
        text: 'After a wormhole\'s lifetime word (16H, 4H, IMM…) there is now, in brackets, the MOST time the hole can still have left, e.g. 16H (12h34m) or 1H (45m). It counts from when someone last set the lifetime. EVE\'s Show Info only gives a rough band and you may have looked late, so the hole can close sooner than this, never later. Once that time has passed it shows minus time, e.g. (−12m), on a flashing red box: the hole has probably gone. It shows wherever the lifetime word shows (on the line, or in the box next to the mouse when the words are switched off), and as "Max time left" when you click a connection. Switch it off with Map settings → Appearance → Connection lines → "Show max time left". The map\'s automatic lifetime step-down (24H → 16H → 4H …) now keeps the same latest time instead of adding a few minutes at every step. Undoing a deleted connection (or system) brings its count back where it was.',
      },
    ],
  },
  {
    date: '16 Oct 2026',
    changes: [
      {
        title: 'Fixed: deleted connections leaving invisible "ghosts"',
        text: 'Deleting a system with several connections could leave some of those connections behind as invisible leftovers — in your browser and sometimes on the server — so they could not be drawn again, or vanished after a page reload. Now every connection really goes when its system is deleted, and comes back properly with Undo.',
      },
      {
        title: 'New: Undo and Redo',
        text: "Undo (↶) and Redo (↷) buttons at the top middle of the map. Undo (or Ctrl+Z) takes back your own changes: moving systems, adding or deleting a system (it comes back in the same spot with its name, tag, status and connections), adding or deleting a connection (it comes back with its lifetime, mass, ship size and signature links), changing a system's or connection's settings, and signatures (a deleted one comes back with its link, an added one is removed, an edited one goes back to how it was). Redo (or Ctrl+Y / Ctrl+Shift+Z) puts back what you just undid; doing something new clears the Redo list. It works like Word: only your own changes, the last 30 steps, forgotten when you reload the page. Not on the Undo list: rally pings, bubbles and 'eyes' (take them off by hand; 'eyes' also come off when the pilot leaves the system or logs off), your Map settings and Appearance, changes the map makes by itself, and other people's changes. Hover a button to see what it will do. If someone else changed that thing after you, it is left alone and you are told. Don't want moves on your Undo list? Untick Map settings → Appearance → Undo / Redo → \"Undo includes moving systems\". Wanderer's own 10-second Ctrl+Z after a signature paste still works as before.",
      },
    ],
  },
  {
    date: '15 Oct 2026',
    changes: [
      {
        title: 'New systems no longer land on top of old ones',
        text: 'When someone jumps into a system that is not on the map yet, its box is now always put in a free spot next to the system they came from. Before, it could sometimes land exactly on top of another box (usually the one to the right), making that system look like it had disappeared.',
      },
      {
        title: 'Lifetime and mass words: own size sliders, stacked',
        text: 'Map settings → Appearance → Connection lines now has a separate "Lifetime word size" and "Mass word size" slider (replacing the one "Status label size"). When both words show on a connection, the lifetime word now sits above the mass word instead of beside it, to save room. The box that appears next to the mouse when you hover a connection follows the same sizes.',
      },
      {
        title: 'New: Ship size box size slider',
        text: 'Map settings → Appearance → Connection lines → "Ship size box size" makes the little coloured S / M / XL box on a connection line smaller or bigger. It starts a bit smaller than before.',
      },
      {
        title: 'New: Simpler k-space colours',
        text: 'Map settings → Appearance → System boxes → "Simpler k-space colours". When ticked, k-space systems use just three colours — blue for high-sec, orange for low-sec, red for null-sec — for the border, the HS / LS / NS letters and the security number, instead of a different colour for every security level.',
      },
      {
        title: 'New: Nebula background strength slider',
        text: 'Map settings → Appearance → System boxes → "Nebula background strength" sets how strongly the faction nebula picture shows behind k-space systems (it needs "Highlight Low/High-security systems" ticked in Map settings).',
      },
      {
        title: 'Rounder, bigger eyes everywhere; softer structure icons',
        text: 'Eyes on structures now have the same rounder shape as eyes on connection ends, and all eyes have a bigger iris and pupil. Structure icons on system boxes are light grey instead of bright white.',
      },
      {
        title: 'Outline thickness: every step now visible',
        text: 'Each step of Map settings → Appearance → System boxes → "Outline thickness" (1, 2, 3, 4 …) now really makes the outline thicker — before, 1 to 3 all looked the same.',
      },
      {
        title: 'EVE-accurate security-status colours',
        text: 'The colours used for security-status borders (when "Colour border by security status" is ticked) now exactly match the colours EVE Online itself uses for each security level, from 1.0 (bright blue) through 0.5 (yellow) to -1.0 (deep purple).',
      },
      {
        title: 'Clearer faction nebula backgrounds on system boxes',
        text: 'When "Highlight Low/High-security systems" is ticked, the faction nebula image behind a k-space system box is now more visible — it was too faint before.',
      },
      {
        title: 'Bigger class letter, system name and static icons',
        text: 'The class letter (e.g. "C4"), the system name and the static wormhole icons on each system box are now 10% larger by default, making them easier to read without touching the text-size slider.',
      },
      {
        title: 'Map zoom starts at 120% instead of 100%',
        text: 'A fresh map (or after "Reset all to default") now opens at 120% zoom rather than 100%, so the system boxes are a bit bigger straight away.',
      },
      {
        title: 'Rounder eye icon',
        text: 'The "watching" eye icon next to a connection is now a smoother almond shape — the pointed corners at the left and right are gone.',
      },
      {
        title: 'Outline-thickness slider works smoothly',
        text: 'The "Outline thickness" slider in Map settings → Appearance → System boxes now steps in whole pixels (1, 2, 3 … px) instead of half-pixels, so every step produces a visible change.',
      },
      {
        title: 'New: Map zoom slider',
        text: 'Map settings → Appearance now starts with a “Map zoom” slider, so you can zoom the map in and out without a mouse wheel. On the Ariadne themes the mouse wheel, trackpad pinch and double-click no longer zoom the map — use the slider instead. Right-drag still moves the map as before.',
      },
      {
        title: 'System boxes are now the same size for everyone',
        text: 'The system box size is now fixed and the same for every pilot (the old size sliders are gone), so when one person spaces systems out on the shared map, it looks the same for everybody and new systems have room. To see things bigger or smaller, use the new Map zoom slider.',
      },
      {
        title: 'A slow flash for connections with 1 hour left too',
        text: 'A wormhole with about 1 hour of life left now flashes gently (slower than the IMM flash). Map settings \u2192 Appearance \u2192 Connection lines has two new tick boxes, \u201cFlash on IMM\u201d and \u201cFlash on 1 hour left\u201d, so anyone who does not want flashing on screen can turn either one off.',
      },
      {
        title: 'Rally window no longer jumps when it opens',
        text: 'The \u201cPing: RALLY\u201d window used to flash up in the middle of the screen for a moment before jumping beside the system. It now opens straight in its proper place.',
      },
      {
        title: 'Rally label\u2019s wormhole numbers, easier to read',
        text: 'On the rally label on the map, a wormhole\u2019s number now drops the \u201cJ\u201d and shows just the 6 digits, sized a little bigger; the last 3 digits (the ones everyone actually says out loud) are brighter than the first 3.',
      },
      {
        title: 'Can\u2019t rally on an unscanned signature',
        text: 'In \u201cPing: RALLY\u201d \u2192 Signatures, a signature nobody has scanned down yet (still just \u201cCosmic Signature\u201d or \u201cUnknown\u201d) is now greyed out and can\u2019t be picked \u2014 you can\u2019t warp to it yet anyway.',
      },
      {
        title: 'Rallying system\u2019s own name stays readable',
        text: 'The system card\u2019s own title (e.g. \u201cC3 J123456\u201d) now shows clearly on top of the big orange rally rings passing over it, instead of getting lost behind them.',
      },
      {
        title: 'K-space system titles now show HS / LS / NS',
        text: 'A high, low or null-sec system\u2019s title now reads \u201cHS / LS / NS \u00b7 System Name \u00b7 security number\u201d, with the letters and the number both coloured by security status and the name in between in the normal colour.',
      },
    ],
  },
  {
    date: '14 Oct 2026',
    changes: [
      {
        title: 'Rally on a wormhole, signature or structure',
        text: 'Right-click a system \u2192 Ping: RALLY: under \u201cRally at\u201d pick the whole system, one of its wormholes (e.g. \u201cC3 J123456 Wormhole\u201d), one of its signatures (in your signature colours) or one of its structures. On the map, big orange rings shrink onto that spot, and a label joined by a dotted line says \u201cRALLY in \u2026 / at the \u2026\u201d plus your message. The Ping window opens beside the system so you can still see it, and can be resized.',
      },
      {
        title: 'Clearer bubble and \u2018eyes\u2019 menus and hover tips',
        text: 'Right-click a wormhole end or a structure icon: the menu now says \u201cReport Bubble\u201d (or \u201cRemove Bubble\u201d if it is already bubbled) and \u201cAdd \u2018eyes\u2019\u201d. Hovering shows coloured details: how long it has been bubbled in red, who reported it and who is watching in blue, how long it has been watched, and the right-click help in light grey.',
      },
      {
        title: 'Choose your signature colours',
        text: 'Signatures window \u2192 cog \u2192 Appearance: pick a colour for each signature group (wormholes, gas, data, relic and so on). Click a group to open the colours, \u21ba puts one back, \u201cReset all to default\u201d puts them all back. Saved in your own browser only.',
      },
      {
        title: 'Rally point easier to see',
        text: 'A system with a rally ping (right-click a system \u2192 Ping: RALLY) now shows moving orange stripes, like normal Wanderer, instead of just a thin orange outline that looked like the \u201cyou are here\u201d border.',
      },
      {
        title: 'Hover tips match the theme',
        text: 'On Ariadne Light and Ariadne Dark, hover tips everywhere now use the page\u2019s light or dark colours. The effect square\u2019s tip shows each bonus with its value in green (good) or red (bad). Hovering a bubbled wormhole end or structure shows how long it has been bubbled and which character marked it.',
      },
      {
        title: 'Gas sites light purple',
        text: 'In the Signatures window, gas sites are now light purple so they stand out from the other sites (needs \u201cColor Signatures by Type\u201d on, which it is by default).',
      },
      {
        title: 'Bigger effect square with details',
        text: 'The wormhole effect square on system boxes is 40% bigger. Hover it to see the effect\u2019s good and bad bonuses at that system\u2019s strength.',
      },
      {
        title: 'Bubbled at the top of the menus',
        text: 'Right-click a wormhole end or a structure icon: Bubbled is now the first option, above Watching.',
      },
      {
        title: "What's new tab",
        text: "This list. Map settings → What's new shows everything Ariadne adds to normal Wanderer.",
      },
      {
        title: 'Wanderer update 1.103.5',
        text: 'Includes Wanderer’s latest version. New: when you paste signatures, new rows flash green and changed rows flash orange. Flash length: Signatures window → cog → Paste-Flash Timing.',
      },
      {
        title: 'IMM connections always flash',
        text: 'A connection set to IMM (collapsing in minutes) now flashes even when a mass status (MASSED / CRIT) is also set.',
      },
      {
        title: 'Hover words only when needed',
        text: 'Hovering a connection only shows the lifetime / mass words that are switched off on the line, so nothing is shown twice.',
      },
      {
        title: 'Statics first, bigger effect square',
        text: 'Top right of a wormhole box: statics come first, then the wormhole effect square, now as tall as the statics text.',
      },
    ],
  },
  {
    date: '13 Oct 2026',
    changes: [
      {
        title: 'Settings window remembers its place',
        text: 'Map settings can be dragged (title bar) and resized (bottom-right corner), the map stays clickable, and it reopens where you left it.',
      },
      {
        title: 'Structure icons on system boxes',
        text: 'Third row of each box: one small white icon per structure (A Astrahus, F Fortizar, K Keepstar, R Raitaru, Az Azbel, S Sotiyo, At Athanor, T Tatara, Mx Metenox, J Ansiblex, P POS…). Hover for type, name and owner.',
      },
      {
        title: 'Watching / bubbled structures',
        text: 'Right-click a structure icon → Watching (your characters in that system) or Bubbled. Watched = amber border + eye with names; bubbled = pink icon + red circle.',
      },
      {
        title: 'Straight connections to systems alongside',
        text: 'A connection to a system straight alongside stays in the middle of the side; other connections on that side fan out around it, so lines never cross.',
      },
      {
        title: 'Hover labels on connections',
        text: 'Hover a wormhole connection to see its lifetime and mass status next to the cursor.',
      },
      {
        title: 'Just show eyes icon',
        text: 'Appearance → Watching eyes → Just show eyes icon: only the eye is drawn, names appear when you hover it.',
      },
      {
        title: 'Home is a marker, not a status',
        text: 'Set Home in the system Edit window (tick box). A home can also be Dangerous, Friendly etc. Several homes allowed. Home look is a setting: Appearance → Home system.',
      },
      {
        title: 'Status colours',
        text: 'A status (Friendly green, Looking for blue, Warning orange, Target purple, Dangerous red) colours only the box fill, so the border keeps its own meaning. Strength: Appearance → Status colour strength.',
      },
      {
        title: 'Wormhole effect square',
        text: 'The wormhole effect is a small coloured square (blue = Pulsar etc.) instead of a word. Hover it for the name.',
      },
    ],
  },
  {
    date: '12 Oct 2026',
    changes: [
      {
        title: 'Ariadne Light / Ariadne Dark themes',
        text: 'Map settings → Common → Theme. Same-size system boxes, coloured class numbers, kills, pilots, region, structure row.',
      },
      {
        title: 'Appearance tab',
        text: 'Map settings → Appearance: sliders for box size, text size, outlines, line thickness, foot size, home look, bubbles, eyes and Signatures window text. Every setting has ↺ back-to-default. Saved in your own browser only.',
      },
      {
        title: 'Connections drawn separately',
        text: 'Each wormhole is its own curved grey line with its own joining point and a rounded “foot” at both ends. EOL = pink, 4h = purple, IMM = red and flashing. Mass: thin red (CRIT) / orange (MASSED) inner line.',
      },
      {
        title: 'Lifetime and mass words on the line',
        text: 'Small 24H / 16H / 4H / 1H / IMM and MASSED / CRIT words just above each connection. Can be switched off in Appearance.',
      },
      {
        title: 'Bubbles and watchers on wormhole ends',
        text: 'Right-click where a connection meets a system: Watching hole (your characters) and Bubbled. Watchers are taken off automatically when they log off or leave the system.',
      },
      {
        title: 'You-are-here border',
        text: 'Systems where your characters are get an amber border.',
      },
      {
        title: 'Mouse',
        text: 'Right-drag moves the map, left-drag draws a selection box.',
      },
    ],
  },
];
