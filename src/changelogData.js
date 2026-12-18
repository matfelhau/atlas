// Endringsloggen som vises på What's new-siden (#/whats-new), nyeste versjon først.
// Skrevet for brukeren: korte linjer på engelsk, sentence case, uten punktum og uten PR-numre.
// Ny brukersynlig endring = én linje øverst i versjonen som er på vei (status 'preview').
// type: new | improved | fixed. area: en av AREAS i src/changelog.js. Testen (test/changelog.test.mjs) sjekker formatet.

export const CHANGELOG = [
  {
    version: '0.1.3',
    status: 'preview',
    date: '2026-12-18',
    highlights: [
      { title: 'A new Home', text: 'Today and Week tabs, a Do now card and a version diary.' },
      { title: 'Planning for every game', text: 'Pulls, savings, goals, odds and an upgrade plan per game.' },
      { title: 'Screen scanner', text: 'Reads Genshin character screens and shows what changed.' },
    ],
    items: [
      // Home
      { type: 'new', area: 'Home', text: 'A Do now card on Today with at most three things to do' },
      { type: 'new', area: 'Home', text: 'Version diary on the Week tab' },
      { type: 'new', area: 'Home', text: 'Today and Week tabs, with one status line per game' },
      { type: 'new', area: 'Home', text: 'Today shows what happened since last time and the next 24 hours' },
      { type: 'new', area: 'Home', text: 'Edit the Home layout: order, size and hidden cards' },
      { type: 'new', area: 'Home', text: 'Pins, recent pages and favourite games' },
      { type: 'new', area: 'Home', text: 'Reset lanes: every daily and weekly reset across games in one view' },
      { type: 'new', area: 'Home', text: 'Stamina card with the exact time resin, power or charge is full' },
      { type: 'new', area: 'Home', text: 'Daily and weekly checklist card' },
      { type: 'new', area: 'Home', text: 'Plan your session and see how long your dailies take' },
      { type: 'new', area: 'Home', text: 'Timeline page with everything that happened, day by day' },
      { type: 'improved', area: 'Home', text: 'Do now names the book series to farm' },

      // Games
      { type: 'new', area: 'Games', text: 'Petit Planet and Neverness to Everness, with real art' },
      { type: 'new', area: 'Games', text: 'Each game has its own side menu, built from its genre' },
      { type: 'new', area: 'Games', text: 'Game overview with key numbers, Next up and Jump back in' },
      { type: 'new', area: 'Games', text: 'Game shelf: give each game a status and keep the rail to what you play' },
      { type: 'new', area: 'Games', text: 'Account and life-sim day at a glance on the game overview' },
      { type: 'new', area: 'Games', text: 'Current banners with character portraits' },
      { type: 'new', area: 'Games', text: 'Update day: what is new for you when a game updates' },
      { type: 'new', area: 'Games', text: 'Version recap for each finished version, with event history' },
      { type: 'new', area: 'Games', text: 'Patch prep tab for the next version' },
      { type: 'new', area: 'Games', text: 'Event rewards card on Library' },
      { type: 'new', area: 'Games', text: 'Rerun forecast for characters you are waiting for' },
      { type: 'new', area: 'Games', text: 'Weekly bosses, with the material each boss drops' },
      { type: 'new', area: 'Games', text: 'Shared farming: plan domains together and count the weekly boss discount' },
      { type: 'new', area: 'Games', text: 'Endgame resets with the next reset time' },
      { type: 'new', area: 'Games', text: 'Genshin: Serenitea Pot coins and the weekly realm shop on Today' },
      { type: 'new', area: 'Games', text: 'Genshin: see when expeditions and the Parametric Transformer are ready' },
      { type: 'new', area: 'Games', text: 'Genshin: see how much resin you lose at the cap' },
      { type: 'new', area: 'Games', text: 'Daily reminder for your HoYoLAB check-in' },
      { type: 'improved', area: 'Games', text: 'Library layout: number row, compact cards and Coming up' },
      { type: 'improved', area: 'Games', text: 'Calendar is a month view with updates and banner phases per game' },
      { type: 'improved', area: 'Games', text: 'Update day shows plan changes only when you have a plan' },

      // Characters
      { type: 'new', area: 'Characters', text: 'Character page for Genshin characters, with art behind every tab' },
      { type: 'new', area: 'Characters', text: 'Constellation tab drawn like the in-game screen' },
      { type: 'new', area: 'Characters', text: 'Edit level, constellation and talents by hand' },
      { type: 'new', area: 'Characters', text: 'Switch character from the tab row with portraits and arrow keys' },
      { type: 'new', area: 'Characters', text: 'Roster table on the Characters tab' },
      { type: 'new', area: 'Characters', text: 'Wishlist for characters you want' },
      { type: 'new', area: 'Characters', text: 'Build targets, build history and compare builds' },
      { type: 'new', area: 'Characters', text: 'Collection timeline' },
      { type: 'new', area: 'Characters', text: 'See what patch notes changed for your characters' },
      { type: 'new', area: 'Characters', text: 'Who should wear this: which characters a scanned artifact suits' },
      { type: 'new', area: 'Characters', text: 'Friendship levels per character' },
      { type: 'improved', area: 'Characters', text: 'Shows why a character has no build yet' },
      { type: 'improved', area: 'Characters', text: 'Bold text in character descriptions' },

      // Planning
      { type: 'new', area: 'Planning', text: 'Pulls page with pity, wallet and 5-star log per gacha game' },
      { type: 'new', area: 'Planning', text: 'Savings: projected pulls by the next patch and wishlist coverage' },
      { type: 'new', area: 'Planning', text: 'See your real primogem change per version on Savings' },
      { type: 'new', area: 'Planning', text: 'Pull odds, with one page for character and light cone banners' },
      { type: 'new', area: 'Planning', text: 'Upgrade plan: a prioritised queue of what to level next' },
      { type: 'new', area: 'Planning', text: 'Goals with pace and ready-made templates' },
      { type: 'new', area: 'Planning', text: 'Track what you spend on each game, with a monthly budget' },
      { type: 'improved', area: 'Planning', text: 'Savings, Patch prep and Upgrade plan show Unknown instead of 0 and mark estimates' },
      { type: 'improved', area: 'Planning', text: 'Odds shows Unknown until you add your wallet' },

      // Stats and records
      { type: 'new', area: 'Stats and records', text: 'Insights: monthly report, luck report and compare two games or months' },
      { type: 'new', area: 'Stats and records', text: 'Versions tab with play time per version and patch rhythm' },
      { type: 'new', area: 'Stats and records', text: 'How you play: your mix of short and long sessions' },
      { type: 'new', area: 'Stats and records', text: 'Session journal with tags and notes' },
      { type: 'new', area: 'Stats and records', text: 'Weekly overview, daily streaks, records, year calendar and Wrapped' },
      { type: 'new', area: 'Stats and records', text: 'Achievements, worked out on this PC' },
      { type: 'new', area: 'Stats and records', text: 'Hall of fame per game, across games and on character pages' },
      { type: 'new', area: 'Stats and records', text: 'Played log in Records: games you finished, with rating' },
      { type: 'new', area: 'Stats and records', text: 'Profile page with name, avatar, banner, showcase and milestones' },
      { type: 'improved', area: 'Stats and records', text: 'Sessions show as a time-of-day timeline' },
      { type: 'improved', area: 'Stats and records', text: 'Hover the All time chart day by day, following the range you pick' },
      { type: 'improved', area: 'Stats and records', text: 'Daily streak as a 30-day strip' },
      { type: 'improved', area: 'Stats and records', text: 'Clearer dates and wording on Pulls, Update day and Version recap' },
      { type: 'fixed', area: 'Stats and records', text: 'Daylight saving no longer breaks streaks, days played or exports' },

      // Scanner
      { type: 'new', area: 'Scanner', text: 'Reads Genshin character screens while the game is open, screen only' },
      { type: 'new', area: 'Scanner', text: 'Recognises the newest Genshin characters' },
      { type: 'new', area: 'Scanner', text: 'Activity list of everything the scanner has read' },
      { type: 'new', area: 'Scanner', text: 'A bell when the scanner updates a character' },
      { type: 'new', area: 'Scanner', text: 'Review values the scanner was unsure about' },
      { type: 'new', area: 'Scanner', text: 'Value history per character, and a way to settle conflicts' },
      { type: 'new', area: 'Scanner', text: 'Scanner health, with a test read of your screen' },
      { type: 'new', area: 'Scanner', text: 'See which characters are scanned' },
      { type: 'fixed', area: 'Scanner', text: 'Reads numbers like 38,041 correctly' },
      { type: 'fixed', area: 'Scanner', text: 'The activity list keeps its order' },

      // Notifications
      { type: 'new', area: 'Notifications', text: 'Notification bell with an inbox in the top bar' },
      { type: 'new', area: 'Notifications', text: 'Windows notifications with quiet hours, paused while you play' },
      { type: 'new', area: 'Notifications', text: 'Choose Bell or Windows per notification type' },
      { type: 'new', area: 'Notifications', text: 'Tray panel: click the icon or press Ctrl+Alt+A for play time and quick launch' },
      { type: 'fixed', area: 'Notifications', text: 'The Notifications settings page no longer crashes' },

      // Settings and data
      { type: 'new', area: 'Settings and data', text: 'Settings in sections, with search' },
      { type: 'new', area: 'Settings and data', text: 'Daily backups you can restore' },
      { type: 'new', area: 'Settings and data', text: 'Export and import your data' },
      { type: 'new', area: 'Settings and data', text: 'Privacy settings: choose what others could see, nothing is sent' },
      { type: 'new', area: 'Settings and data', text: 'Start with Windows, and see which games are running' },
      { type: 'improved', area: 'Settings and data', text: 'Imported data is checked before it is saved' },
      { type: 'fixed', area: 'Settings and data', text: 'Links only open in the browser when they are web links' },

      // Look and feel
      { type: 'new', area: 'Look and feel', text: 'What\'s new page and a footer with the version' },
      { type: 'new', area: 'Look and feel', text: 'Top bar with back and forward, search on Ctrl+K and tracking status' },
      { type: 'new', area: 'Look and feel', text: 'Keyboard shortcuts page and right-click menus' },
      { type: 'new', area: 'Look and feel', text: 'Text size, high contrast and colour-blind safe charts' },
      { type: 'new', area: 'Look and feel', text: 'Yellow bar at the top when an update is ready' },
      { type: 'new', area: 'Look and feel', text: 'Atlas Preview has a teal star, so it stands out in the taskbar' },
      { type: 'improved', area: 'Look and feel', text: 'One button look everywhere, and a design reference page' },
      { type: 'improved', area: 'Look and feel', text: 'Game banners are full-width art that fades into the page' },
      { type: 'improved', area: 'Look and feel', text: 'Library card art fills the whole card' },
      { type: 'improved', area: 'Look and feel', text: 'Each game uses its official app icon' },
      { type: 'fixed', area: 'Look and feel', text: 'Small issues found clicking through the app' },
    ],
  },
  {
    version: '0.1.2',
    status: 'released',
    date: '2026-12-17',
    highlights: [],
    items: [
      { type: 'new', area: 'Look and feel', text: 'New compass logo' },
      { type: 'improved', area: 'Games', text: 'New Genshin banner art' },
    ],
  },
  {
    version: '0.1.1',
    status: 'released',
    date: '2026-12-17',
    highlights: [],
    items: [
      { type: 'new', area: 'Settings and data', text: 'Atlas updates itself in the background' },
    ],
  },
  {
    version: '0.1.0',
    status: 'released',
    date: '2026-12-17',
    highlights: [],
    items: [
      { type: 'new', area: 'Stats and records', text: 'Tracks play time for your games while Atlas runs in the tray' },
      { type: 'new', area: 'Characters', text: 'Your Genshin characters' },
      { type: 'new', area: 'Stats and records', text: 'Stats page with play time per day and per game' },
      { type: 'new', area: 'Settings and data', text: 'Settings for tracking, games and the tray' },
    ],
  },
];
