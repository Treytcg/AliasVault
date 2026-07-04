/* =========================================================================
 * Alias Vault — script.js
 * A fully offline, deterministic fictional-identity vault.
 *
 * ARCHITECTURE OVERVIEW
 * ---------------------
 * 1. DATA        — the fixed word pools every alias is built from.
 * 2. RNG         — seeded, order-independent random number generation.
 * 3. GENERATOR   — pure functions: (seed, id) -> identical person, forever.
 * 4. MAPPING     — pure function: (seed, month, day) -> male id + female id.
 * 5. STORE       — localStorage persistence for user data (tags/notes/etc).
 * 6. INDEX       — background-built compact search index over 100k aliases.
 * 7. SEARCH      — instant fuzzy search over the index.
 * 8. UI          — router, views, components, settings, shortcuts.
 *
 * DETERMINISM CONTRACT
 * --------------------
 * The "dataset" of 100,000 people is virtual: every alias is derived from
 * hash(seed + id), so alias #18472 is byte-for-byte identical on every
 * device, every day, forever — until the seed changes. This gives the
 * permanence of a pre-generated dataset with none of the storage cost.
 *
 * IDs 1..50000       -> male aliases
 * IDs 50001..100000  -> female aliases
 * ========================================================================= */

'use strict';

/* =========================================================================
 * SECTION 1 — DATA POOLS
 * These pools ARE the dataset definition. aliases.json mirrors this object
 * for tooling/reference; the app embeds it so index.html works over file://.
 * To add a new profile field later: add a pool here, add ONE draw at the
 * END of the draw order in generateAlias(), and add a row in FIELD_GROUPS.
 * ========================================================================= */
const DATA = {
  firstMale: ["James","Michael","David","Daniel","Marcus","Anthony","Brian","Kevin","Eric","Jason","Derek","Trevor","Malik","Andre","Victor","Adrian","Caleb","Elliot","Grant","Harvey","Isaac","Jonah","Kyle","Lance","Miles","Nathan","Owen","Preston","Quentin","Russell","Spencer","Theo","Vince","Wesley","Xavier","Zane","Alan","Bennett","Carl","Dexter","Emmett","Felix","Gordon","Hugo","Ivan","Julian","Kenneth","Leon","Martin","Nolan","Oscar","Patrick","Reuben","Silas","Tobias","Warren","Abel","Bruce","Clifford","Dominic","Edgar","Franklin","Gerald","Harold","Irving","Jerome","Keith","Lawrence","Maurice","Norman","Otis","Percy","Raymond","Stanley","Terrence","Vernon","Wallace","Aaron","Blake","Cole","Dean","Evan","Finn","Gavin","Heath","Ian","Jared","Kurt","Logan","Mason","Neil","Omar","Paul","Reid","Seth","Troy","Wade","Yusuf","Clark","Duane","Everett"],
  firstFemale: ["Sarah","Emily","Jessica","Amanda","Rachel","Nicole","Laura","Megan","Brooke","Danielle","Vanessa","Tessa","Maya","Alicia","Bianca","Camille","Daphne","Elena","Fiona","Gabrielle","Harper","Iris","Jasmine","Kendra","Lydia","Miranda","Naomi","Olivia","Paige","Quinn","Rosa","Sabrina","Talia","Uma","Valerie","Willa","Yvonne","Zoe","Adele","Bridget","Celeste","Diana","Eleanor","Faith","Gloria","Hazel","Ingrid","Josephine","Katherine","Lorraine","Margaret","Nadine","Opal","Pearl","Regina","Sylvia","Thelma","Vera","Wanda","Audrey","Bonnie","Carmen","Dolores","Edith","Frances","Gwen","Helen","Irene","Joan","Kay","Lucille","Mabel","Nora","Phyllis","Ruth","Stella","Vivian","Amber","Brianna","Chloe","Delia","Erin","Faye","Gina","Holly","Ivy","Jenna","Kara","Lena","Mia","Nina","Piper","Rhea","Sienna","Tara","Una","Violet","Wren","Yara","Cora","Dana"],
  middleMale: ["Lee","Ray","James","Allen","Wayne","Dean","Scott","Paul","Grant","Cole","Reid","Blake","Chase","Drew","Eugene","Francis","Glenn","Howard","Jude","Kent","Lane","Neal","Pierce","Quinn","Ross","Shane","Todd","Vaughn","Ward","Xavier","Arthur","Bernard","Curtis","Douglas","Edwin","Floyd","George","Henry","Irving","Joseph","Kenneth","Lewis","Mitchell","Nathaniel","Oliver","Preston","Randall","Samuel","Thomas","Vincent"],
  middleFemale: ["Anne","Marie","Rose","Jane","Grace","Claire","Mae","Lynn","Beth","Dawn","Eve","Faye","Gail","Hope","Ivy","Joy","Kate","Lea","Michelle","Nicole","Paige","Quinn","Rae","Sky","Tess","Vale","Wren","Elaine","Bernice","Camille","Denise","Estelle","Florence","Georgia","Harriet","Irene","Juliet","Kathleen","Louise","Madeline","Noelle","Ophelia","Patricia","Renee","Simone","Therese","Victoria","Willow","Yvette","Celine"],
  last: ["Carter","Brooks","Hayes","Sullivan","Bennett","Coleman","Reyes","Foster","Griffin","Hawkins","Jennings","Lawson","Mercer","Nolan","Osborne","Prescott","Quigley","Ramsey","Sheffield","Thornton","Underwood","Vance","Whitfield","Yates","Ashford","Barlow","Callahan","Delgado","Emerson","Fleming","Galloway","Harrington","Ingram","Jacobs","Kendall","Lockhart","Monroe","Norwood","Overton","Pemberton","Quintana","Rockwell","Stanton","Tillman","Vaughn","Wexley","Abernathy","Bradshaw","Crawford","Donovan","Ellsworth","Fairbanks","Granger","Holloway","Irwin","Jefferson","Kirkland","Langley","Mansfield","Nightingale","Oakley","Pennington","Radcliffe","Sinclair","Templeton","Vanderberg","Waverly","Youngblood","Ainsley","Blackwood","Colby","Drummond","Easton","Falkner","Goodwin","Hutchins","Iverson","Kessler","Landry","Marlowe","Newhall","Ormsby","Pritchard","Rutherford","Seabrook","Thatcher","Vickers","Winslow","Archer","Bowman","Chandler","Draper","Fletcher","Gardner","Harper","Mason","Porter","Sawyer","Turner","Weaver"],
  occupations: [["Elementary School Teacher","Education"],["High School Teacher","Education"],["Librarian","Education"],["Tutor","Education"],["Registered Nurse","Healthcare"],["Physical Therapist","Healthcare"],["Dental Hygienist","Healthcare"],["Pharmacist","Healthcare"],["Paramedic","Healthcare"],["Veterinary Technician","Healthcare"],["Electrician","Skilled Trades"],["Plumber","Skilled Trades"],["Carpenter","Skilled Trades"],["Welder","Skilled Trades"],["HVAC Technician","Skilled Trades"],["Auto Mechanic","Skilled Trades"],["Machinist","Skilled Trades"],["Graphic Designer","Creative"],["Photographer","Creative"],["Illustrator","Creative"],["Interior Designer","Creative"],["Florist","Creative"],["Musician","Creative"],["Potter","Creative"],["Software Developer","Technology"],["IT Support Specialist","Technology"],["Network Administrator","Technology"],["Data Analyst","Technology"],["Web Designer","Technology"],["Accountant","Finance"],["Bookkeeper","Finance"],["Bank Teller","Finance"],["Insurance Adjuster","Finance"],["Chef","Food Service"],["Baker","Food Service"],["Barista","Food Service"],["Restaurant Manager","Food Service"],["Butcher","Food Service"],["Park Ranger","Outdoors"],["Landscaper","Outdoors"],["Arborist","Outdoors"],["Farmer","Outdoors"],["Fishing Guide","Outdoors"],["Marine Biologist","Science"],["Lab Technician","Science"],["Meteorologist","Science"],["Geologist","Science"],["Archivist","Science"],["Warehouse Manager","Logistics"],["Truck Driver","Logistics"],["Dispatcher","Logistics"],["Postal Worker","Logistics"],["Retail Manager","Retail"],["Bookstore Owner","Retail"],["Antique Dealer","Retail"],["Hardware Store Clerk","Retail"],["Hotel Concierge","Hospitality"],["Travel Agent","Hospitality"],["Tour Guide","Hospitality"],["Event Planner","Hospitality"],["Firefighter","Public Service"],["City Planner","Public Service"],["Bus Driver","Public Service"],["Court Reporter","Public Service"],["Journalist","Media"],["Copy Editor","Media"],["Radio Host","Media"],["Podcast Producer","Media"],["Yoga Instructor","Fitness"],["Personal Trainer","Fitness"],["Swim Coach","Fitness"],["Massage Therapist","Fitness"],["Tailor","Craft"],["Cobbler","Craft"],["Watchmaker","Craft"],["Upholsterer","Craft"],["Real Estate Agent","Real Estate"],["Property Manager","Real Estate"],["Home Inspector","Real Estate"],["Museum Curator","Culture"],["Art Teacher","Culture"],["Theater Stage Manager","Culture"],["Dance Instructor","Culture"]],
  states: [["Alabama","Birmingham","Huntsville","Mobile"],["Arizona","Phoenix","Tucson","Flagstaff"],["California","Sacramento","Fresno","San Diego"],["Colorado","Denver","Boulder","Fort Collins"],["Connecticut","Hartford","New Haven","Stamford"],["Florida","Orlando","Tampa","Jacksonville"],["Georgia","Atlanta","Savannah","Athens"],["Idaho","Boise","Coeur d'Alene","Twin Falls"],["Illinois","Chicago","Springfield","Peoria"],["Indiana","Indianapolis","Fort Wayne","Bloomington"],["Iowa","Des Moines","Cedar Rapids","Iowa City"],["Kansas","Wichita","Topeka","Lawrence"],["Kentucky","Louisville","Lexington","Bowling Green"],["Louisiana","Baton Rouge","Lafayette","Shreveport"],["Maine","Portland","Bangor","Augusta"],["Maryland","Baltimore","Annapolis","Frederick"],["Massachusetts","Worcester","Springfield","Lowell"],["Michigan","Grand Rapids","Ann Arbor","Lansing"],["Minnesota","Minneapolis","Duluth","Rochester"],["Missouri","Kansas City","St. Louis","Columbia"],["Montana","Billings","Missoula","Bozeman"],["Nebraska","Omaha","Lincoln","Kearney"],["Nevada","Reno","Henderson","Carson City"],["New Hampshire","Manchester","Concord","Nashua"],["New Jersey","Newark","Trenton","Princeton"],["New Mexico","Albuquerque","Santa Fe","Las Cruces"],["New York","Buffalo","Rochester","Albany"],["North Carolina","Charlotte","Raleigh","Asheville"],["Ohio","Columbus","Cleveland","Cincinnati"],["Oklahoma","Oklahoma City","Tulsa","Norman"],["Oregon","Portland","Eugene","Bend"],["Pennsylvania","Pittsburgh","Harrisburg","Erie"],["South Carolina","Charleston","Columbia","Greenville"],["Tennessee","Nashville","Memphis","Knoxville"],["Texas","Austin","San Antonio","Fort Worth"],["Utah","Salt Lake City","Provo","Ogden"],["Vermont","Burlington","Montpelier","Stowe"],["Virginia","Richmond","Norfolk","Charlottesville"],["Washington","Spokane","Tacoma","Olympia"],["Wisconsin","Milwaukee","Madison","Green Bay"]],
  eyeColors: ["Brown","Dark Brown","Hazel","Green","Blue","Gray","Amber"],
  hairColors: ["Black","Dark Brown","Brown","Light Brown","Blonde","Auburn","Red","Gray","Salt & Pepper"],
  bloodTypes: ["O+","O-","A+","A-","B+","B-","AB+","AB-"],
  foods: ["Lasagna","Tacos","Pad Thai","Grilled Salmon","BBQ Ribs","Margherita Pizza","Pho","Chicken Parmesan","Gumbo","Bibimbap","Falafel Wrap","Shepherd's Pie","Jambalaya","Ramen","Enchiladas","Pot Roast","Fish & Chips","Butter Chicken","Pierogi","Clam Chowder","Fried Rice","Gnocchi","Pulled Pork Sandwich","Stuffed Peppers","Chili"],
  drinks: ["Iced Tea","Lemonade","Cold Brew Coffee","Sparkling Water","Hot Chocolate","Chai Latte","Root Beer","Fresh Orange Juice","Green Tea","Arnold Palmer","Ginger Ale","Horchata","Cream Soda","Cucumber Water","Matcha Latte"],
  desserts: ["Tiramisu","Key Lime Pie","Brownies","Crème Brûlée","Apple Pie","Cheesecake","Baklava","Peach Cobbler","Churros","Carrot Cake","Banana Pudding","Lemon Bars","Ice Cream Sundae","Bread Pudding","Macarons"],
  restaurantTypes: ["Cozy Diner","Family-Style Italian","Taqueria","Sushi Bar","BBQ Joint","Farm-to-Table Bistro","Old-School Steakhouse","Noodle House","Neighborhood Pizzeria","Seafood Shack","Vegetarian Café","Southern Kitchen"],
  snacks: ["Trail Mix","Kettle Chips","String Cheese","Popcorn","Pretzels","Apple Slices & Peanut Butter","Hummus & Pita","Beef Jerky","Granola Bar","Mixed Nuts","Rice Cakes","Dark Chocolate"],
  colors: ["Forest Green","Navy Blue","Burgundy","Mustard Yellow","Teal","Charcoal","Lavender","Rust Orange","Sage","Plum","Slate Blue","Coral","Olive","Cobalt","Dusty Rose"],
  animals: ["Dog","Cat","Owl","Fox","Otter","Elephant","Red Panda","Horse","Dolphin","Hawk","Turtle","Rabbit","Wolf","Penguin","Bear","Hummingbird","Manatee","Raccoon"],
  weathers: ["Crisp autumn mornings","Warm summer evenings","Gentle rain","First snowfall","Sunny with a breeze","Foggy mornings","Thunderstorms from indoors","Cool spring afternoons"],
  holidays: ["Thanksgiving","Fourth of July","New Year's Eve","Halloween","Labor Day weekend","Memorial Day","Valentine's Day","St. Patrick's Day"],
  seasons: ["Spring","Summer","Autumn","Winter"],
  hobbies: ["Woodworking","Gardening","Baking bread","Birdwatching","Home brewing","Quilting","Model building","Vinyl collecting","Astronomy","Genealogy","Calligraphy","Beekeeping","Fossil hunting","Soap making","Metal detecting","Bonsai","Leathercraft","Puzzle solving","Kite flying","Candle making"],
  outdoorActivities: ["Hiking","Kayaking","Fishing","Trail running","Rock climbing","Cycling","Camping","Stargazing","Paddleboarding","Snowshoeing","Geocaching","Disc golf"],
  indoorActivities: ["Reading","Cooking new recipes","Board games","Painting","Journaling","Playing piano","Knitting","Home theater nights","Baking","Chess","Yoga","Building puzzles"],
  boardGames: ["Chess","Scrabble","Catan","Ticket to Ride","Backgammon","Carcassonne","Codenames","Azul","Dominoes","Wingspan","Cribbage","Pandemic"],
  videoGameGenres: ["Puzzle","Strategy","Simulation","Adventure","Racing","Platformer","City Builder","RPG","Rhythm","Sandbox"],
  bookGenres: ["Mystery","Historical Fiction","Biography","Science Fiction","Fantasy","True Crime","Poetry","Travel Writing","Cozy Mystery","Nature Writing"],
  movieGenres: ["Classic Westerns","Film Noir","Romantic Comedy","Documentary","Thriller","Animated Films","Courtroom Drama","Adventure","Heist Films","Slow-Burn Drama"],
  tvGenres: ["Cooking Competitions","Nature Documentaries","Detective Series","Home Renovation","Sitcoms","Period Dramas","Game Shows","Anthology Series"],
  musicGenres: ["Classic Rock","Jazz","Bluegrass","Motown","Folk","Blues","Big Band","Soul","Country","Classical","Reggae","Indie Folk"],
  vacations: ["A cabin by a quiet lake","A national park road trip","A beach week on the Gulf Coast","A historic small-town getaway","A mountain lodge in autumn","A coastal lighthouse tour","A desert stargazing trip","A river cruise","A ski weekend","A hot springs retreat"],
  dreamVacations: ["Seeing the northern lights in Alaska","Walking the Camino de Santiago","A month in the Scottish Highlands","Island hopping in Greece","A safari in Kenya","The Trans-Siberian Railway","Cherry blossom season in Japan","Patagonia by backpack","The fjords of Norway","New Zealand's South Island"],
  bucketList: ["Learn to sail","Write a novel","See a total solar eclipse","Run a half marathon","Build a canoe by hand","Learn a second language","Grow a prize-winning tomato","Sleep under the stars in the desert","Take a cross-country train","Learn to blacksmith","Perform at an open mic","Restore an old car","Hike a 14er","Master sourdough","Visit all fifty states"],
  petPreferences: ["Dog person","Cat person","Both dogs and cats","Fish and quiet aquariums","Birds","No pets, loves visiting others'","Reptiles","Small animals like rabbits"],
  coffeeTea: ["Coffee, black","Coffee with cream","Tea, always","Both, depends on the day","Decaf after noon","Espresso enthusiast"],
  morningNight: ["Early morning person","Night owl","Somewhere in between","Depends on the season"],
  learningStyles: ["Hands-on learner","Visual learner","Learns by reading","Learns by teaching others","Learns by listening"],
  introExtro: ["Introvert","Extrovert","Ambivert","Introvert with extrovert moments","Extrovert who needs quiet Sundays"],
  scaleWords: ["Low","Below average","Moderate","Above average","High","Very high"],
  stressResponses: ["Goes for a long walk","Cleans the whole house","Calls an old friend","Makes lists until it feels manageable","Cooks something complicated","Sleeps on it","Works with their hands","Puts on loud music"],
  commStyles: ["Direct and brief","Warm and chatty","Thoughtful, chooses words carefully","Storyteller","Listener first, talker second","Dry and understated"],
  humorStyles: ["Dry wit","Dad jokes","Observational","Self-deprecating","Puns, unapologetically","Deadpan","Slapstick appreciator"],
  loveLanguages: ["Quality time","Acts of service","Words of affirmation","Gifts","Physical affection"],
  moods: ["Content","Optimistic","Reflective","Energized","Calm","Curious","Nostalgic","Determined","Playful","Peaceful","Focused","Cheerful","Wistful","Adventurous","Grounded"],
  emotions: ["Quiet gratitude","Gentle excitement","Steady confidence","Mild restlessness","Warm nostalgia","Fresh inspiration","Easy contentment","Hopeful anticipation"],
  motivations: ["Finishing a long-running project","Making someone's day better","Learning one new thing","Getting outside before sunset","Crossing three things off the list","Calling family this week","Saving for the next trip","Keeping a good streak alive"],
  obstacles: ["A leaky faucet that won't quit","Too many library books, not enough time","A garden bed that needs weeding","An inbox that got away from them","A stubborn crossword clue","Deciding what's for dinner","A closet that needs reorganizing","A squeaky door hinge"],
  quotes: ["The best time to plant a tree was twenty years ago. The second best time is now.","Little by little, one travels far.","A ship in harbor is safe, but that is not what ships are built for.","Do what you can, with what you have, where you are.","The days are long, but the years are short.","Every path has its puddle.","Slow is smooth, and smooth is fast.","Well begun is half done.","Fall seven times, stand up eight.","Comparison is the thief of joy.","Make hay while the sun shines.","A change is as good as a rest.","The obstacle is the way.","What we learn with pleasure we never forget.","Measure twice, cut once."],
  activities: ["Trying a new recipe from a borrowed cookbook","Reorganizing the garage, finally","Walking the long way to the coffee shop","Writing an actual paper letter","Repotting the houseplants","Learning three chords on the guitar","Photographing the neighborhood at golden hour","Visiting the farmers market early","Fixing that one wobbly chair","Starting a 1,000-piece puzzle"],
  conversationStarters: ["What's the best meal you've had this year?","If you could master any skill overnight, what would it be?","What's a small thing that always makes your day?","What's the most interesting place you've ever gotten lost?","Coffee or tea — and how do you take it?","What hobby would you pick up if time were no object?","What's a book or show you recommend to everyone?","What's your ideal Saturday morning?"],
  vacationRecs: ["A slow weekend in a walkable historic district","Two nights at a lakeside cabin with a good book","A day trip to the nearest botanical garden","A scenic-railway ride with a picnic","An off-season beach town wander","A state park with a waterfall trail"],
  spendToday: ["puttering in the garden and losing track of time","at the library, leaving with more books than planned","trying a new trail and photographing everything","batch-cooking for the week with music on","browsing a flea market for one perfect find","fixing something small and feeling great about it","planning the next trip with maps spread on the table","people-watching from a good café window seat"],
  emojis: ["🌿","📚","☕","🎣","🧭","🔧","🎨","🌦️","🦉","🚴","🏕️","🎲","🍞","🌻","📻","🧩","🗺️","🎸","🔭","🍂"],
  strengths: ["Patient under pressure","Great listener","Reliable to a fault","Quick learner","Steady hands","Good with names","Natural organizer","Calm in a crisis","Generous with time","Resourceful fixer","Honest, kindly","Strong follow-through","Curious about everything","Good judge of character","Finds the practical path"],
  weaknesses: ["Overcommits to projects","Terrible at small talk before coffee","Keeps too many browser tabs open, mentally","Procrastinates on paperwork","Can't leave a hardware store empty-handed","Stubborn about doing things the hard way","Loses track of time when focused","Says yes too often","Hoards useful scraps","Second-guesses finished work","Impatient with slow walkers","Forgets to take breaks","Over-plans vacations","Under-plans groceries","Sentimental about old tools"],
  goals: ["Finish the workshop shelf project","Read twenty books this year","Visit two new state parks","Learn basic bread baking","Save for a canoe","Host a proper dinner party","Keep the garden alive through August","Write to an old friend monthly","Take a photography class","Do one repair per weekend","Learn to identify ten local birds","Try one new recipe a week","Walk 500 miles this year","Digitize the family photos","Build a birdhouse that birds actually use"],
  fears: ["Public speaking without notes","Deep water at night","Losing the family recipes","Karaoke","Wasps in the shed","Forgetting a good idea before writing it down","Small talk at big parties","Flat tires on road trips","Power outages mid-project","Being late to things that matter"],
  palettes: [["#3E5C4B","#D9A441","#F0EBDD","#22303A"],["#54446B","#C98A5B","#EFE6DA","#2B2438"],["#2F5D62","#E0A458","#F4EFE6","#1E3231"],["#7A4A3A","#A9C0A6","#F2ECE3","#3A2E28"],["#41547A","#C9A24B","#EDEAE2","#232C3F"],["#5C6B3E","#D97B5B","#F1EDE1","#2E3524"],["#6B3E52","#8FAE9C","#F0E9E4","#35202B"],["#3A6073","#D9B15C","#EFEDE6","#20333D"]],
  genericPlaces: ["Local history museum","Aquarium","Independent coffee shop","Photography walk downtown","Kayak rental on the nearest river","Picnic in the biggest park","Used bookstore crawl","Botanical garden","Retro arcade","Mini golf","Nearby campground","Fishing pier","Live music at a small venue","Art festival or gallery night","Farmers market","Walking trail loop","Matinee at the movie theater","Escape room","Bowling alley","Scenic overlook drive","Antique mall","Nature center","Community theater show","Food truck park"]
};

/* Default configuration. config.json mirrors this; localStorage overrides it. */
const DEFAULT_CONFIG = {
  seed: 'alias-vault-2026',
  datasetSize: 100000, // 50,000 male (1..50000) + 50,000 female (50001..100000)
  halfSize: 50000,
  birthYearMin: 1946,
  birthYearMax: 2004,
  includeLeapDay: true,
  /* Monthly rotating alias email. month -> emailRotation[(month - 1) % length].
   * Deterministic, local-date only. Empty by default: configure your own
   * addresses during first-run setup or later in Settings -> Email rotation
   * (admin only). Any list length works, e.g. six addresses cycle Jan..Jun
   * then repeat Jul..Dec. Example placeholders:
   *   ['email1@example.com', ..., 'email6@example.com'] */
  emailRotation: []
};

/* =========================================================================
 * SECTION 2 — SEEDED RNG
 * xmur3 string hash -> 32-bit state -> mulberry32 stream.
 * Every alias gets its OWN stream keyed by (seed, id), so generation is
 * order-independent: alias #77 is identical whether generated 1st or last.
 * ========================================================================= */
function xmur3(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rngFor = (key) => mulberry32(xmur3(key));
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const pickN = (rng, arr, n) => {           // n distinct picks, deterministic
  const pool = arr.slice(), out = [];
  for (let i = 0; i < n && pool.length; i++) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return out;
};
const intIn = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1)); // inclusive

/* =========================================================================
 * SECTION 3 — THE GENERATOR
 * generateAlias(id, seed, {full}) is a PURE function.
 * DRAW ORDER IS THE DETERMINISM CONTRACT: core fields draw first (used by
 * the search index), extended fields draw after. New fields must be
 * appended to the END so existing aliases never shift.
 * ========================================================================= */
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];

function generationFor(year) {
  if (year <= 1945) return 'Silent Generation';
  if (year <= 1964) return 'Baby Boomer';
  if (year <= 1980) return 'Generation X';
  if (year <= 1996) return 'Millennial';
  return 'Generation Z';
}
function ageFrom(y, m, d, ref) {
  let age = ref.getFullYear() - y;
  if (ref.getMonth() + 1 < m || (ref.getMonth() + 1 === m && ref.getDate() < d)) age--;
  return age;
}
const isMaleId = (id) => id <= DEFAULT_CONFIG.halfSize;

/**
 * Generate alias `id` (1..100000) under `seed`.
 * opts.full=false returns only the cheap core fields (used by search index).
 */
function generateAlias(id, seed, opts = {}) {
  const cfg = (typeof AV !== 'undefined' && AV.config) || DEFAULT_CONFIG;
  const male = isMaleId(id);
  const rng = rngFor(seed + ':alias:' + id);

  /* ---- CORE DRAWS (index-visible; order frozen) ---- */
  const first = pick(rng, male ? DATA.firstMale : DATA.firstFemale);
  const middle = pick(rng, male ? DATA.middleMale : DATA.middleFemale);
  const last = pick(rng, DATA.last);
  const birthYear = intIn(rng, cfg.birthYearMin, cfg.birthYearMax);
  const birthMonth = intIn(rng, 1, 12);
  const birthDay = intIn(rng, 1, MONTH_DAYS[birthMonth - 1]); // Feb capped at 28
  const occ = pick(rng, DATA.occupations);
  const st = pick(rng, DATA.states);
  const city = st[1 + Math.floor(rng() * 3)];

  const core = {
    id, gender: male ? 'Male' : 'Female',
    firstName: first, middleName: middle, lastName: last,
    fullName: `${first} ${middle} ${last}`,
    birthYear, birthMonth, birthDay,
    birthday: `${MONTH_NAMES[birthMonth - 1]} ${birthDay}, ${birthYear}`,
    occupation: occ[0], industry: occ[1],
    state: st[0], city
  };
  if (!opts.full) return core;

  /* ---- EXTENDED DRAWS (append-only; add new fields at the bottom) ---- */
  const p = core;
  p.heightIn = male ? intIn(rng, 65, 76) : intIn(rng, 60, 71);
  p.height = `${Math.floor(p.heightIn / 12)}'${p.heightIn % 12}"`;
  p.weight = (male ? intIn(rng, 150, 235) : intIn(rng, 110, 190)) + ' lbs';
  p.eyeColor = pick(rng, DATA.eyeColors);
  p.hairColor = pick(rng, DATA.hairColors);
  p.bloodType = pick(rng, DATA.bloodTypes);
  p.favoriteFood = pick(rng, DATA.foods);
  p.favoriteDrink = pick(rng, DATA.drinks);
  p.favoriteDessert = pick(rng, DATA.desserts);
  p.favoriteRestaurantType = pick(rng, DATA.restaurantTypes);
  p.favoriteSnack = pick(rng, DATA.snacks);
  p.favoriteColor = pick(rng, DATA.colors);
  p.favoriteAnimal = pick(rng, DATA.animals);
  p.favoriteWeather = pick(rng, DATA.weathers);
  p.favoriteHoliday = pick(rng, DATA.holidays);
  p.favoriteSeason = pick(rng, DATA.seasons);
  p.favoriteHobby = pick(rng, DATA.hobbies);
  p.favoriteOutdoor = pick(rng, DATA.outdoorActivities);
  p.favoriteIndoor = pick(rng, DATA.indoorActivities);
  p.favoriteBoardGame = pick(rng, DATA.boardGames);
  p.favoriteVideoGameGenre = pick(rng, DATA.videoGameGenres);
  p.favoriteBookGenre = pick(rng, DATA.bookGenres);
  p.favoriteMovieGenre = pick(rng, DATA.movieGenres);
  p.favoriteTvGenre = pick(rng, DATA.tvGenres);
  p.favoriteMusicGenre = pick(rng, DATA.musicGenres);
  p.favoriteVacation = pick(rng, DATA.vacations);
  p.dreamVacation = pick(rng, DATA.dreamVacations);
  p.bucketList = pickN(rng, DATA.bucketList, 5);
  p.petPreference = pick(rng, DATA.petPreferences);
  p.coffeeOrTea = pick(rng, DATA.coffeeTea);
  p.morningOrNight = pick(rng, DATA.morningNight);
  p.learningStyle = pick(rng, DATA.learningStyles);
  p.introExtro = pick(rng, DATA.introExtro);
  p.creativity = pick(rng, DATA.scaleWords);
  p.optimism = pick(rng, DATA.scaleWords);
  p.organization = pick(rng, DATA.scaleWords);
  p.empathy = pick(rng, DATA.scaleWords);
  p.curiosity = pick(rng, DATA.scaleWords);
  p.riskTolerance = pick(rng, DATA.scaleWords);
  p.stressResponse = pick(rng, DATA.stressResponses);
  p.communicationStyle = pick(rng, DATA.commStyles);
  p.humorStyle = pick(rng, DATA.humorStyles);
  p.loveLanguage = pick(rng, DATA.loveLanguages);
  p.politicalPreference = 'Not Specified';
  p.religion = 'Not Specified';
  p.strengths = pickN(rng, DATA.strengths, 5);
  p.weaknesses = pickN(rng, DATA.weaknesses, 5);
  p.goals = pickN(rng, DATA.goals, 5);
  p.fears = pickN(rng, DATA.fears, 5);
  p.favoriteActivities = pickN(rng, DATA.activities, 5);
  p.vacationActivities = pickN(rng, DATA.outdoorActivities.concat(DATA.indoorActivities), 5);
  p.dreamDestinations = pickN(rng, DATA.dreamVacations, 5);
  p.favoriteQuote = pick(rng, DATA.quotes);
  p.palette = pick(rng, DATA.palettes);
  p.emoji = pick(rng, DATA.emojis);
  p.signature = `${first} ${middle[0]}. ${last}`;

  /* ---- DERIVED (no draws) ---- */
  const now = new Date();
  p.age = ageFrom(birthYear, birthMonth, birthDay, now);
  p.generation = generationFor(birthYear);
  p.biography = buildBiography(p);
  p.personalitySummary = buildPersonalitySummary(p);
  return p;
}

/** Template-composed 3-paragraph biography — deterministic because every
 *  input field is deterministic. */
function buildBiography(p) {
  const pr = p.gender === 'Male' ? ['He', 'he', 'His', 'his', 'him'] : ['She', 'she', 'Her', 'her', 'her'];
  return [
    `${p.firstName} ${p.lastName} was born on ${p.birthday} and grew up around ${p.city}, ${p.state}. ` +
    `A ${p.generation.toLowerCase().includes('gen') ? p.generation : p.generation} through and through, ${pr[1]} found ${pr[3]} way into ${p.industry.toLowerCase()} early, and today works as a${'AEIOU'.includes(p.occupation[0]) ? 'n' : ''} ${p.occupation.toLowerCase()}. ` +
    `Colleagues would describe ${pr[4]} as ${p.communicationStyle.toLowerCase()}, with a ${p.humorStyle.toLowerCase()} sense of humor that shows up when least expected.`,

    `Outside of work, ${p.firstName} is happiest ${p.morningOrNight.toLowerCase().startsWith('early') ? 'in the early hours' : 'once the day settles down'}, usually with ${p.coffeeOrTea.toLowerCase()} close at hand. ` +
    `${pr[2]} great love is ${p.favoriteHobby.toLowerCase()}, though ${p.favoriteOutdoor.toLowerCase()} and ${p.favoriteIndoor.toLowerCase()} compete for weekend time. ` +
    `A self-identified ${p.introExtro.toLowerCase()}, ${pr[1]} recharges with ${p.favoriteWeather.toLowerCase()} and a good ${p.favoriteBookGenre.toLowerCase()} book, ideally with ${p.favoriteSnack.toLowerCase()} within reach.`,

    `Ask about the future and ${p.firstName} lights up: ${p.dreamVacation.toLowerCase()} sits at the top of the list, right after "${p.bucketList[0].toLowerCase()}". ` +
    `${pr[0]} keeps a soft spot for ${p.favoriteSeason.toLowerCase()} in ${p.state}, ${p.favoriteHoliday} dinners, and any excuse to order ${p.favoriteFood.toLowerCase()}. ` +
    `When stress hits, ${p.firstName} ${p.stressResponse.toLowerCase().replace(/^goes/, 'goes').replace(/^./, c => c.toLowerCase())} — it has never once failed.`
  ];
}
function buildPersonalitySummary(p) {
  return `${p.firstName} is ${p.introExtro.toLowerCase() === 'introvert' ? 'an' : p.introExtro[0].toLowerCase().match(/[aeiou]/) ? 'an' : 'a'} ${p.introExtro.toLowerCase()} with ${p.optimism.toLowerCase()} optimism and ${p.curiosity.toLowerCase()} curiosity. ` +
    `${p.gender === 'Male' ? 'He' : 'She'} is ${p.organization.toLowerCase()} on organization, ${p.empathy.toLowerCase()} on empathy, and carries ${p.riskTolerance.toLowerCase()} risk tolerance — the kind of person whose love language is ${p.loveLanguage.toLowerCase()} and whose default setting is "${p.learningStyle.toLowerCase()}".`;
}

/** Day-flavored fields: same alias + same calendar date = same mood, quote,
 *  activity, etc. Tomorrow, the persona "wakes up" slightly different. */
function dailyFlavor(alias, seed, dateKey) {
  const rng = rngFor(`${seed}:day:${alias.id}:${dateKey}`);
  return {
    mood: pick(rng, DATA.moods),
    emotion: pick(rng, DATA.emotions),
    motivation: pick(rng, DATA.motivations),
    obstacle: pick(rng, DATA.obstacles),
    quote: pick(rng, DATA.quotes),
    activity: pick(rng, DATA.activities),
    vacationRec: pick(rng, DATA.vacationRecs),
    conversationStarter: pick(rng, DATA.conversationStarters),
    meal: pick(rng, DATA.foods),
    weatherPref: pick(rng, DATA.weathers),
    luckyNumber: intIn(rng, 1, 99),
    emoji: pick(rng, DATA.emojis),
    spendToday: pick(rng, DATA.spendToday)
  };
}

/* =========================================================================
 * SECTION 4 — DATE → ALIAS MAPPING
 * Pure function of (seed, month, day). mapping.json ships the default-seed
 * table as a human-readable reference; the app always computes it live so
 * everything works over file:// with zero fetches.
 * ========================================================================= */
function mappingFor(month, day, seed) {
  const half = DEFAULT_CONFIG.halfSize;
  return {
    male: 1 + (xmur3(`${seed}:map:M:${month}-${day}`) % half),
    female: half + 1 + (xmur3(`${seed}:map:F:${month}-${day}`) % half)
  };
}
function buildFullMapping(seed, includeLeap = true) {
  const out = {};
  for (let m = 1; m <= 12; m++) {
    const days = m === 2 && includeLeap ? 29 : MONTH_DAYS[m - 1];
    for (let d = 1; d <= days; d++) out[`${m}-${d}`] = mappingFor(m, d, seed);
  }
  return out;
}

/* Monthly rotating alias email. Pure function of (month, config) — month is
 * 1..12 from the LOCAL system clock only. Independent of day, year, seed,
 * and the alias dataset; changing it never touches the mapping above. */
function emailForMonth(month, config) {
  const list = (config && config.emailRotation) || DEFAULT_CONFIG.emailRotation;
  if (!list || !list.length) return '';
  return list[(month - 1) % list.length];
}

/* =========================================================================
 * SECTION 4b — ACL (role-based access, fed by the auth layer)
 * The auth gate (auth.js) sets window.ACL_USER before boot. Standard users
 * see a small, deterministic, single-gender slice of the dataset:
 *   1) the 366 daily-mapped aliases of their gender (calendar-coherent), then
 *   2) extra ids seeded from hash(seed:acct:userId:i) up to their size cap.
 * The slice is a pure function of (seed, user) — no dataset regeneration,
 * no effect on the core generator or mapping.
 * ========================================================================= */
const ACL = {
  user: null,
  allowed: null,   // Set of ids, or null = unrestricted
  list: null,      // sorted array of allowed ids (search/index iteration)
  init(user) {
    this.user = user || null;
    this.allowed = null; this.list = null;
    if (!user || user.role === 'admin' || user.fullDataset) return;
    const seed = AV.config.seed, half = DEFAULT_CONFIG.halfSize;
    const male = user.gender === 'male';
    const ids = new Set();
    for (let m = 1; m <= 12; m++) {
      const days = m === 2 && AV.config.includeLeapDay ? 29 : MONTH_DAYS[m - 1];
      for (let d = 1; d <= days; d++) {
        const map = mappingFor(m, d, seed);
        ids.add(male ? map.male : map.female);
      }
    }
    const target = Math.max(366, Math.min(1000, user.datasetSize || 366));
    for (let i = 0; ids.size < target; i++) {
      const id = 1 + (xmur3(`${seed}:acct:${user.id}:${i}`) % half);
      ids.add(male ? id : id + half);
    }
    this.allowed = ids;
    this.list = Array.from(ids).sort((a, b) => a - b);
  },
  isAdmin() { return !this.user || this.user.role === 'admin'; },
  restricted() { return this.allowed !== null; },
  canSee(id) { return this.allowed === null || this.allowed.has(id); },
  gender() { return this.user && this.user.role === 'standard' ? this.user.gender : null; },
  total() { return this.allowed ? this.allowed.size : AV.config.datasetSize; }
};

/* =========================================================================
 * SECTION 5 — STORE (user data persistence)
 * Everything the USER creates lives in localStorage under one key, so
 * export/import/backup/restore is a single JSON blob.
 * ========================================================================= */
const STORE_KEY = 'aliasVault.v1';
/* Per-account isolation: each standard user gets their own storage blob.
 * The admin keeps the original key so pre-auth vault data survives. */
function storeKey() {
  const u = typeof window !== 'undefined' && window.ACL_USER;
  return (!u || u.role === 'admin') ? STORE_KEY : STORE_KEY + ':' + u.id;
}
const Store = {
  data: null,
  defaults() {
    return {
      config: Object.assign({}, DEFAULT_CONFIG),
      settings: { theme: 'dark', accent: 'brass' },
      tags: {},        // { aliasId: ["Costco", ...] }
      notes: {},       // { aliasId: [{id, text, created, updated}] }
      favorites: [],   // [aliasId]
      pinned: [],      // [aliasId]
      recent: [],      // [aliasId] most-recent-first, capped
      viewCounts: {},  // { aliasId: n }
      attractions: null // optional imported { "city name": ["place", ...] }
    };
  },
  load() {
    try {
      const raw = localStorage.getItem(storeKey());
      this.data = raw ? Object.assign(this.defaults(), JSON.parse(raw)) : this.defaults();
    } catch (e) { this.data = this.defaults(); }
    /* Config keys added in later versions (e.g. emailRotation) must survive
     * an older saved blob: merge saved config OVER current defaults. */
    this.data.config = Object.assign({}, DEFAULT_CONFIG, this.data.config || {});
    return this.data;
  },
  save() { try { localStorage.setItem(storeKey(), JSON.stringify(this.data)); } catch (e) { console.warn('Save failed', e); } },
  reset() { localStorage.removeItem(storeKey()); this.load(); }
};

/* Global app state */
const AV = {
  config: null,
  today: new Date(),
  view: 'home',
  homeGender: 'male',
  currentAliasId: null,
  searchIndex: null,   // array of compact strings, position = id-1
  indexBuilt: 0,       // ids indexed so far
  calMonth: new Date().getMonth() + 1
};

const dateKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

/* =========================================================================
 * SECTION 6 — SEARCH INDEX
 * A compact lowercase string per alias:  "first|middle|last|birthday|year|
 * occupation|city|state|id". Built in idle-time chunks so the UI never
 * blocks; search works progressively and shows build progress.
 * ~100k entries ≈ 7 MB — comfortably inside the RAM budget.
 * ========================================================================= */
const Index = {
  CHUNK: 4000,
  start() {
    AV.searchIndex = new Array(AV.config.datasetSize); // sparse when restricted
    AV.indexBuilt = 0;
    this.tick();
  },
  tick() {
    const run = () => {
      const scope = ACL.restricted() ? ACL.list : null; // restricted: only allowed ids
      const total = scope ? scope.length : AV.config.datasetSize;
      const end = Math.min(AV.indexBuilt + Index.CHUNK, total);
      const seed = AV.config.seed;
      for (let k = AV.indexBuilt; k < end; k++) {
        const id = scope ? scope[k] : k + 1;
        const c = generateAlias(id, seed, { full: false });
        AV.searchIndex[id - 1] = (
          c.firstName + '|' + c.middleName + '|' + c.lastName + '|' +
          c.birthday + '|' + c.birthYear + '|' + MONTH_NAMES[c.birthMonth - 1] + '|' +
          c.occupation + '|' + c.city + '|' + c.state + '|#' + id
        ).toLowerCase();
      }
      AV.indexBuilt = end;
      UI.updateIndexProgress();
      if (end < total) Index.tick();
    };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 300 });
    else setTimeout(run, 16);
  }
};

/* =========================================================================
 * SECTION 7 — SEARCH
 * Instant substring search with a light fuzzy fallback (subsequence match)
 * and field filters like  occupation:nurse  state:ohio  year:1978  id:1234
 * ========================================================================= */
const Search = {
  FIELD_POS: { first: 0, middle: 1, last: 2, birthday: 3, year: 4, month: 5, occupation: 6, city: 7, state: 8, id: 9 },
  fuzzyHit(hay, needle) { // ordered-subsequence match, e.g. "jmscrt" ~ "james carter"
    let i = 0;
    for (let j = 0; j < hay.length && i < needle.length; j++) if (hay[j] === needle[i]) i++;
    return i === needle.length;
  },
  run(query, limit = 60) {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const filters = [], words = [];
    q.split(/\s+/).forEach(t => {
      const m = t.match(/^(first|middle|last|birthday|year|month|occupation|city|state|id|tag):(.+)$/);
      if (m) filters.push([m[1], m[2]]); else words.push(t);
    });

    // tag: filter searches user tags rather than the generated index
    const tagFilter = filters.find(f => f[0] === 'tag');
    let candidateIds = null;
    if (tagFilter) {
      candidateIds = Object.keys(Store.data.tags)
        .filter(id => Store.data.tags[id].some(t => t.toLowerCase().includes(tagFilter[1])))
        .map(Number)
        .filter(id => ACL.canSee(id));
    }

    const results = [];
    const scan = candidateIds || (ACL.restricted() ? ACL.list.slice(0, AV.indexBuilt) : null);
    const N = scan ? scan.length : AV.indexBuilt;
    for (let k = 0; k < N && results.length < limit; k++) {
      const id = scan ? scan[k] : k + 1;
      const row = AV.searchIndex[id - 1];
      if (!row) continue;
      let ok = true;
      const cols = row.split('|');
      for (const [f, v] of filters) {
        if (f === 'tag') continue;
        if (!cols[Search.FIELD_POS[f]].includes(v)) { ok = false; break; }
      }
      if (ok) for (const w of words) {
        if (!row.includes(w) && !(w.length >= 3 && Search.fuzzyHit(row, w))) { ok = false; break; }
      }
      if (ok) results.push(id);
    }
    return results;
  },
  /* Deep search over generated biographies/free text — slower, on demand,
   * scans a bounded window so it stays responsive. */
  deep(query, limit = 30) {
    const q = query.trim().toLowerCase();
    if (q.length < 3) return [];
    const out = [];
    for (let id = 1; id <= Math.min(AV.indexBuilt, AV.config.datasetSize) && out.length < limit; id++) {
      if (AV.searchIndex[id - 1] && AV.searchIndex[id - 1].includes(q)) { out.push(id); continue; }
    }
    if (out.length) return out;
    // fall back to sampling full profiles (biography text) — bounded work
    for (let id = 1; id <= 5000 && out.length < limit; id++) {
      const p = generateAlias(id, AV.config.seed, { full: true });
      if ((p.biography.join(' ') + ' ' + p.personalitySummary).toLowerCase().includes(q)) out.push(id);
    }
    return out;
  }
};

/* =========================================================================
 * SECTION 8 — SMALL UTILITIES (avatar, markdown, escaping, clipboard)
 * ========================================================================= */
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Procedural SVG "seal" avatar: monogram in a stamped ring, colored from
 *  the alias palette. Zero image assets, unique per person. */
function avatarSVG(p, size = 96) {
  const [c1, c2, c3, c4] = p.palette;
  const initials = p.firstName[0] + p.lastName[0];
  const rot = (xmur3(AV.config.seed + ':av:' + p.id) % 14) - 7;
  return `<svg class="avatar" width="${size}" height="${size}" viewBox="0 0 96 96" role="img" aria-label="Seal avatar for ${esc(p.fullName)}">
    <circle cx="48" cy="48" r="46" fill="${c3}"/>
    <circle cx="48" cy="48" r="46" fill="none" stroke="${c1}" stroke-width="3"/>
    <circle cx="48" cy="48" r="38" fill="none" stroke="${c2}" stroke-width="1.5" stroke-dasharray="4 3" transform="rotate(${rot} 48 48)"/>
    <text x="48" y="58" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="30" font-weight="bold" fill="${c4}">${esc(initials)}</text>
    <text x="48" y="76" text-anchor="middle" font-family="ui-monospace, monospace" font-size="7" letter-spacing="1.5" fill="${c1}">№ ${String(p.id).padStart(6, '0')}</text>
  </svg>`;
}

/** Minimal, safe Markdown: headings, bold, italic, code, links, lists, hr. */
function renderMarkdown(src) {
  const lines = esc(src).split('\n');
  let html = '', inList = false;
  const inline = (s) => s
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  for (const raw of lines) {
    const line = raw.trimEnd();
    const li = line.match(/^[-*] (.*)/);
    if (li) { if (!inList) { html += '<ul>'; inList = true; } html += `<li>${inline(li[1])}</li>`; continue; }
    if (inList) { html += '</ul>'; inList = false; }
    if (/^---+$/.test(line)) { html += '<hr>'; continue; }
    const h = line.match(/^(#{1,3}) (.*)/);
    if (h) { const n = h[1].length; html += `<h${n + 3}>${inline(h[2])}</h${n + 3}>`; continue; }
    if (line === '') { html += ''; continue; }
    html += `<p>${inline(line)}</p>`;
  }
  if (inList) html += '</ul>';
  return html;
}

function copyText(text, msg) {
  const done = () => UI.toast(msg || 'Copied to clipboard');
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => fallback());
  else fallback();
  function fallback() {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (e) {}
    ta.remove();
  }
}

function trackView(id) {
  const d = Store.data;
  d.recent = [id].concat(d.recent.filter(x => x !== id)).slice(0, 30);
  d.viewCounts[id] = (d.viewCounts[id] || 0) + 1;
  Store.save();
}

/* =========================================================================
 * SECTION 9 — UI
 * Hash router + view renderers. Each view is a function that returns HTML;
 * event delegation on #app keeps listeners to a handful.
 * ========================================================================= */
const FIELD_GROUPS = [ // Alias Details layout — add new fields here too
  ['Identity', [['Alias ID', p => '#' + String(p.id).padStart(6, '0')], ['Full Name', 'fullName'], ['First Name', 'firstName'], ['Middle Name', 'middleName'], ['Last Name', 'lastName'], ['Gender', 'gender'], ['Signature', 'signature']]],
  ['Birth & Age', [['Birthday', 'birthday'], ['Birth Year', 'birthYear'], ['Birth Month', p => MONTH_NAMES[p.birthMonth - 1]], ['Birth Day', 'birthDay'], ['Age', 'age'], ['Generation', 'generation']]],
  ['Physical', [['Height', 'height'], ['Weight', 'weight'], ['Eye Color', 'eyeColor'], ['Hair Color', 'hairColor'], ['Blood Type', 'bloodType']]],
  ['Work & Home', [['Occupation', 'occupation'], ['Industry', 'industry'], ['City', 'city'], ['State', 'state']]],
  ['Food & Drink', [['Favorite Food', 'favoriteFood'], ['Favorite Drink', 'favoriteDrink'], ['Favorite Dessert', 'favoriteDessert'], ['Restaurant Type', 'favoriteRestaurantType'], ['Favorite Snack', 'favoriteSnack'], ['Coffee or Tea', 'coffeeOrTea']]],
  ['Favorites', [['Color', 'favoriteColor'], ['Animal', 'favoriteAnimal'], ['Weather', 'favoriteWeather'], ['Holiday', 'favoriteHoliday'], ['Season', 'favoriteSeason'], ['Hobby', 'favoriteHobby'], ['Outdoor Activity', 'favoriteOutdoor'], ['Indoor Activity', 'favoriteIndoor'], ['Board Game', 'favoriteBoardGame'], ['Video Game Genre', 'favoriteVideoGameGenre'], ['Book Genre', 'favoriteBookGenre'], ['Movie Genre', 'favoriteMovieGenre'], ['TV Genre', 'favoriteTvGenre'], ['Music Genre', 'favoriteMusicGenre']]],
  ['Travel', [['Favorite Vacation', 'favoriteVacation'], ['Dream Vacation', 'dreamVacation'], ['Pet Preference', 'petPreference']]],
  ['Personality', [['Morning or Night', 'morningOrNight'], ['Learning Style', 'learningStyle'], ['Introvert / Extrovert', 'introExtro'], ['Creativity', 'creativity'], ['Optimism', 'optimism'], ['Organization', 'organization'], ['Empathy', 'empathy'], ['Curiosity', 'curiosity'], ['Risk Tolerance', 'riskTolerance'], ['Stress Response', 'stressResponse'], ['Communication Style', 'communicationStyle'], ['Humor Style', 'humorStyle'], ['Love Language', 'loveLanguage'], ['Political Preference', 'politicalPreference'], ['Religion', 'religion']]]
];

const NAV = [
  ['home', 'Home', '⌂'], ['calendar', 'Calendar', '▦'], ['search', 'Search', '⌕'],
  ['alias', 'Alias Details', '❏'], ['places', 'Places', '◎'], ['tags', 'Tags', '⌗'],
  ['notes', 'Notes', '✎'], ['favorites', 'Favorites', '★'], ['stats', 'Statistics', '∿'],
  ['settings', 'Settings', '⚙'], ['admin', 'Admin', '⛨'], ['about', 'About', 'ℹ']
];
/* Views visible to the current role. 'admin' view is admin-only. */
function navFor() { return NAV.filter(([id]) => id !== 'admin' || ACL.isAdmin()); }
const ACCENTS = { brass: '#C9A24B', copper: '#C77B4F', teal: '#4FA8A0', violet: '#8B7BD8', rose: '#C76A8A', steel: '#6E8FBF' };

const UI = {
  el: null,
  init() {
    if (this._inited) return; // idempotent boot: never double-attach listeners
    this._inited = true;
    this.el = document.getElementById('app');
    this.renderShell();
    window.addEventListener('hashchange', () => this.route());
    document.body.addEventListener('click', (e) => this.onClick(e));
    document.body.addEventListener('input', (e) => this.onInput(e));
    this.applyTheme();
    this.route();
    this.keyboard();
  },

  /* ---------- routing ---------- */
  route() {
    const [view, arg] = (location.hash.replace(/^#\/?/, '') || 'home').split('/');
    AV.view = navFor().some(n => n[0] === view) ? view : 'home';
    if (AV.view === 'alias' && arg) AV.currentAliasId = parseInt(arg, 10);
    document.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('active', b.dataset.nav === AV.view));
    this.renderView();
    document.getElementById('main').scrollTop = 0;
  },
  go(view, arg) { location.hash = '#/' + view + (arg != null ? '/' + arg : ''); },

  renderShell() {
    const nav = navFor();
    const navBtns = nav.map(([id, label, icon]) =>
      `<button class="nav-btn" data-nav="${id}" aria-label="${label}"><span class="nav-icon" aria-hidden="true">${icon}</span><span class="nav-label">${label}</span></button>`).join('');
    const acct = ACL.user
      ? `<div class="acct mono"><span id="acctName"></span> · ${ACL.isAdmin() ? 'ADMIN' : 'USER'}</div>
         <button class="btn small" data-action="logout" style="margin-top:6px">Sign out</button>`
      : '';
    this.el.innerHTML = `
      <aside class="sidebar" aria-label="Primary navigation">
        <div class="brand"><span class="brand-mark">◈</span><span class="brand-name">Alias Vault</span><span class="brand-sub">FICTIONAL IDENTITY FILE</span></div>
        <nav class="nav">${navBtns}</nav>
        <div class="sidebar-foot mono">${ACL.isAdmin() ? 'SEED · <span id="seedTag"></span>' : `<span class="muted">DATASET · ${ACL.total().toLocaleString()} FILES</span>`}${acct}</div>
      </aside>
      <main id="main" class="main" tabindex="-1"></main>
      <nav class="bottombar" aria-label="Mobile navigation">${nav.slice(0, 5).map(([id, label, icon]) =>
        `<button class="nav-btn" data-nav="${id}" aria-label="${label}"><span class="nav-icon">${icon}</span><span class="nav-label">${label}</span></button>`).join('')}
        <button class="nav-btn" data-action="more-nav" aria-label="More"><span class="nav-icon">⋯</span><span class="nav-label">More</span></button>
      </nav>
      <div id="toast" class="toast" role="status" aria-live="polite"></div>
      <div id="sheet" class="sheet" hidden></div>`;
    const st = document.getElementById('seedTag');
    if (st) st.textContent = AV.config.seed;
    const an = document.getElementById('acctName');
    if (an && ACL.user) an.textContent = ACL.user.username; // textContent: user-supplied
  },

  renderView() {
    const main = document.getElementById('main');
    const fn = Views[AV.view] || Views.home;
    main.innerHTML = fn();
    if (AV.view === 'stats') Views.drawStats();
  },

  /* ---------- event delegation ---------- */
  onClick(e) {
    const nav = e.target.closest('[data-nav]');
    if (nav) return this.go(nav.dataset.nav);
    const act = e.target.closest('[data-action]');
    if (!act) return;
    const a = act.dataset.action, id = act.dataset.id ? parseInt(act.dataset.id, 10) : AV.currentAliasId;
    const A = Actions[a];
    if (A) A(id, act);
  },
  onInput(e) {
    const t = e.target;
    if (t.id === 'searchBox') Views.runSearch(t.value);
    if (t.id === 'placesBox') Views.runPlaces();
    if (t.id === 'tagSearchBox') Views.renderTagResults(t.value);
    if (t.id === 'noteSearchBox') Views.renderNotesList(t.value);
    if (t.classList.contains('note-editor')) Actions.autosaveNote(t);
  },

  /* ---------- helpers ---------- */
  toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(this._tt); this._tt = setTimeout(() => t.classList.remove('show'), 2200);
  },
  updateIndexProgress() {
    const bar = document.getElementById('idxBar');
    if (bar) {
      const total = ACL.total();
      const pct = Math.round(100 * AV.indexBuilt / total);
      bar.style.width = pct + '%';
      const lbl = document.getElementById('idxLbl');
      if (lbl) lbl.textContent = pct >= 100 ? `All ${total.toLocaleString()} files indexed` : `Indexing files… ${pct}%`;
      if (pct >= 100) setTimeout(() => { const w = document.getElementById('idxWrap'); if (w) w.classList.add('done'); }, 600);
    }
  },
  applyTheme() {
    const s = Store.data.settings;
    document.documentElement.dataset.theme = s.theme;
    document.documentElement.style.setProperty('--accent', ACCENTS[s.accent] || ACCENTS.brass);
  },
  keyboard() {
    document.addEventListener('keydown', (e) => {
      if (e.target.matches('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey) return;
      const map = { '/': () => { this.go('search'); setTimeout(() => { const b = document.getElementById('searchBox'); if (b) b.focus(); }, 50); e.preventDefault(); },
        'h': () => this.go('home'), 'c': () => this.go('calendar'), 'f': () => this.go('favorites'),
        't': () => Actions.toggleTheme(), 'g': () => { if (ACL.gender()) return; AV.homeGender = AV.homeGender === 'male' ? 'female' : 'male'; if (AV.view === 'home') this.renderView(); } };
      if (map[e.key]) map[e.key]();
    });
  }
};

/* ---------- shared component renderers ---------- */
function aliasRowHTML(id) {
  const c = generateAlias(id, AV.config.seed, { full: false });
  const fav = Store.data.favorites.includes(id) ? '★ ' : '';
  return `<button class="row" data-action="open" data-id="${id}">
    <span class="row-id mono">#${String(id).padStart(6, '0')}</span>
    <span class="row-name">${fav}${esc(c.fullName)}</span>
    <span class="row-meta">${esc(c.occupation)} · ${esc(c.city)}, ${esc(c.state)}</span>
  </button>`;
}
function stampHTML(text) { return `<div class="stamp mono">${esc(text)}</div>`; }
function collapsible(title, inner, open) {
  return `<details class="section" ${open ? 'open' : ''}><summary>${esc(title)}</summary><div class="section-body">${inner}</div></details>`;
}
function kvGrid(pairs) {
  return `<dl class="kv">${pairs.map(([k, v]) => `<div class="kv-item"><dt>${esc(k)}</dt><dd>${esc(v == null ? '—' : v)}</dd></div>`).join('')}</dl>`;
}
function listHTML(items) { return `<ul class="plain">${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`; }

/* =========================================================================
 * SECTION 10 — VIEWS
 * ========================================================================= */
const Views = {
  /* ----- HOME: today's dossier card ----- */
  home() {
    const t = AV.today = new Date();
    const lock = ACL.gender();
    if (lock) AV.homeGender = lock;
    const map = mappingFor(t.getMonth() + 1, t.getDate(), AV.config.seed);
    const id = AV.homeGender === 'male' ? map.male : map.female;
    const p = generateAlias(id, AV.config.seed, { full: true });
    const day = dailyFlavor(p, AV.config.seed, dateKey(t));
    const dstr = `${MONTH_NAMES[t.getMonth()]} ${t.getDate()}, ${t.getFullYear()}`;
    const toggle = lock
      ? `<div class="gender-toggle" role="group" aria-label="Alias gender"><span class="tog on locked">${lock === 'male' ? 'Male' : 'Female'} dataset</span></div>`
      : `<div class="gender-toggle" role="group" aria-label="Choose alias gender">
        <button class="tog ${AV.homeGender === 'male' ? 'on' : ''}" data-action="gender" data-g="male">Male</button>
        <button class="tog ${AV.homeGender === 'female' ? 'on' : ''}" data-action="gender" data-g="female">Female</button>
      </div>`;
    return `
    <header class="page-head">
      <div class="eyebrow mono">FILE OPENED · ${esc(dstr).toUpperCase()}</div>
      <h1>Today’s Alias</h1>
      ${toggle}
    </header>
    <section class="dossier">
      <div class="dossier-top">
        ${avatarSVG(p, 112)}
        <div class="dossier-id">
          <div class="eyebrow mono">ALIAS № ${String(p.id).padStart(6, '0')} · ${esc(p.gender).toUpperCase()}</div>
          <h2 class="display-name">${esc(p.fullName)}</h2>
          <div class="sub">${esc(p.occupation)} — ${esc(p.city)}, ${esc(p.state)}</div>
          <div class="sub muted">${esc(p.birthday)} · Age ${p.age} · ${esc(p.generation)}</div>
        </div>
        ${stampHTML('PERMANENT RECORD')}
      </div>
      <div class="identity-strip" aria-label="Quick identity">
        ${[['First Name', p.firstName], ['Last Name', p.lastName],
           ['Birthday', `${p.birthYear}-${String(p.birthMonth).padStart(2, '0')}-${String(p.birthDay).padStart(2, '0')}`]]
          .map(([k, v]) => `<div class="id-cell"><div class="cell-k mono">${esc(k)}</div><div class="id-v">${esc(v)}</div></div>`).join('')}
      </div>
      ${ACL.isAdmin() ? (emailForMonth(t.getMonth() + 1, AV.config) ? `<div class="email-identity" aria-label="Current alias email">
        <div class="email-info">
          <div class="cell-k mono">CURRENT ALIAS EMAIL · ${esc(MONTH_NAMES[t.getMonth()]).toUpperCase()}</div>
          <div class="email-addr mono">${esc(emailForMonth(t.getMonth() + 1, AV.config))}</div>
        </div>
        <button class="btn small copy-email" data-action="copy-email" title="Copy this month’s alias email">⧉ Copy<span class="tip" aria-hidden="true">Copied</span></button>
      </div>` : `<div class="email-identity muted" aria-label="Email rotation not configured">
        <div class="email-info"><div class="cell-k mono">MONTHLY ALIAS EMAIL</div>
        <div class="hint">No rotation configured. Add your addresses in <a href="#/settings">Settings → Email rotation</a>.</div></div>
      </div>`) : ''}
      <div class="today-grid">
        ${[['Current Mood', day.mood], ['Current Motivation', day.motivation], ['Current Challenge', day.obstacle],
          ['Today’s Activity', day.activity], ['Vacation Recommendation', day.vacationRec], ['Conversation Starter', day.conversationStarter],
          ['Favorite Meal Today', day.meal], ['Weather Preference', day.weatherPref], ['Lucky Number', day.luckyNumber],
          ['Favorite Color', p.favoriteColor], ['Favorite Animal', p.favoriteAnimal], ['Random Emoji', day.emoji]]
          .map(([k, v]) => `<div class="today-cell"><div class="cell-k mono">${esc(k)}</div><div class="cell-v">${esc(v)}</div></div>`).join('')}
      </div>
      <blockquote class="today-quote">“${esc(day.quote)}”<footer>Today’s quote</footer></blockquote>
      <p class="spend">Would probably spend today <em>${esc(day.spendToday)}</em>.</p>
      <div class="btnrow">
        <button class="btn primary" data-action="open" data-id="${p.id}">Open full file</button>
        <button class="btn" data-action="copy-name" data-id="${p.id}">Copy name</button>
        <button class="btn" data-action="fav" data-id="${p.id}">${Store.data.favorites.includes(p.id) ? '★ Favorited' : '☆ Favorite'}</button>
      </div>
    </section>
    <p class="fineprint">Alias Vault is for low-stakes, everyday privacy — coffee orders, rewards accounts, guest lists. Never use an alias where accuracy is required: legal, financial, medical, employment, insurance, or government contexts.</p>`;
  },

  /* ----- CALENDAR ----- */
  calendar() {
    const m = AV.calMonth, seed = AV.config.seed;
    const days = m === 2 && AV.config.includeLeapDay ? 29 : MONTH_DAYS[m - 1];
    const t = new Date();
    let cells = '';
    for (let d = 1; d <= days; d++) {
      const map = mappingFor(m, d, seed);
      const lock = ACL.gender();
      const today = (t.getMonth() + 1 === m && t.getDate() === d) ? ' today' : '';
      let btns = '';
      if (lock !== 'female') {
        const mc = generateAlias(map.male, seed, { full: false });
        btns += `<button class="cal-alias" data-action="open" data-id="${map.male}" title="${esc(mc.fullName)}">♂ ${esc(mc.firstName)} ${esc(mc.lastName)}</button>`;
      }
      if (lock !== 'male') {
        const fc = generateAlias(map.female, seed, { full: false });
        btns += `<button class="cal-alias" data-action="open" data-id="${map.female}" title="${esc(fc.fullName)}">♀ ${esc(fc.firstName)} ${esc(fc.lastName)}</button>`;
      }
      cells += `<div class="cal-cell${today}">
        <div class="cal-day mono">${d}${d === 29 && m === 2 ? ' · leap' : ''}</div>
        ${btns}
      </div>`;
    }
    return `
    <header class="page-head"><div class="eyebrow mono">365 DAYS · ONE MALE + ONE FEMALE EACH · PERMANENT</div><h1>Calendar</h1></header>
    <div class="month-tabs">${MONTH_NAMES.map((n, i) =>
      `<button class="chip ${i + 1 === m ? 'on' : ''}" data-action="cal-month" data-m="${i + 1}">${n.slice(0, 3)}</button>`).join('')}</div>
    <div class="cal-grid">${cells}</div>`;
  },

  /* ----- SEARCH ----- */
  search() {
    return `
    <header class="page-head"><div class="eyebrow mono">${ACL.restricted() ? ACL.total().toLocaleString() + ' FILES · YOUR DATASET' : '100,000 FILES'} · FUZZY MATCH · FILTERS</div><h1>Search</h1></header>
    <div id="idxWrap" class="idx ${AV.indexBuilt >= AV.config.datasetSize ? 'done' : ''}">
      <div class="idx-track"><div id="idxBar" class="idx-bar" style="width:${Math.round(100 * AV.indexBuilt / AV.config.datasetSize)}%"></div></div>
      <div id="idxLbl" class="mono muted">${AV.indexBuilt >= AV.config.datasetSize ? 'All 100,000 files indexed' : 'Indexing files…'}</div>
    </div>
    <input id="searchBox" class="input big" type="search" placeholder="Name, birthday, occupation, city, #id — or filters like occupation:nurse state:ohio year:1978 tag:costco" autocomplete="off" aria-label="Search aliases">
    <p class="hint muted">Tips: press <kbd>/</kbd> anywhere to jump here · fuzzy matching kicks in for words of 3+ letters · combine filters and words freely.</p>
    <div id="searchResults" class="rows"></div>`;
  },
  runSearch(q) {
    const box = document.getElementById('searchResults');
    if (!box) return;
    if (!q.trim()) { box.innerHTML = ''; return; }
    const ids = Search.run(q);
    box.innerHTML = ids.length ? ids.map(aliasRowHTML).join('')
      : `<div class="empty">No files match “${esc(q)}” yet.${AV.indexBuilt < AV.config.datasetSize ? ' The index is still building — try again in a moment.' : ' Try fewer words or a filter like <span class="mono">last:carter</span>.'}</div>`;
  },

  /* ----- ALIAS DETAILS ----- */
  alias() {
    const id = AV.currentAliasId;
    if (!id) return `<header class="page-head"><h1>Alias Details</h1></header><div class="empty">Open any alias from Home, Calendar, or Search to see its full file here.</div>`;
    if (!ACL.canSee(id)) return `<header class="page-head"><h1>Alias Details</h1></header><div class="empty">File №${String(id).padStart(6, '0')} is not in your account’s dataset. Ask your admin if you need broader access.</div>`;
    trackView(id);
    const p = generateAlias(id, AV.config.seed, { full: true });
    const day = dailyFlavor(p, AV.config.seed, dateKey(new Date()));
    const tags = Store.data.tags[id] || [];
    const notes = Store.data.notes[id] || [];
    const isFav = Store.data.favorites.includes(id);
    const isPin = Store.data.pinned.includes(id);
    return `
    <header class="page-head">
      <div class="eyebrow mono">ALIAS № ${String(id).padStart(6, '0')} · ${esc(p.gender).toUpperCase()} FILE</div>
      <h1 class="display-name">${esc(p.fullName)}</h1>
      <div class="btnrow">
        <button class="btn" data-action="copy-alias">Copy alias</button>
        <button class="btn" data-action="print-card">Print alias card</button>
        <button class="btn" data-action="fav" data-id="${id}">${isFav ? '★ Favorited' : '☆ Favorite'}</button>
        <button class="btn" data-action="pin" data-id="${id}">${isPin ? '⚑ Pinned' : '⚐ Pin'}</button>
        <button class="btn" data-action="add-tag">＋ Tag</button>
        <button class="btn" data-action="add-note">＋ Note</button>
      </div>
    </header>
    <div id="printCard" class="dossier compact">
      <div class="dossier-top">${avatarSVG(p, 96)}
        <div class="dossier-id">
          <h2 class="display-name">${esc(p.fullName)}</h2>
          <div class="sub">${esc(p.occupation)} — ${esc(p.city)}, ${esc(p.state)}</div>
          <div class="sub muted">${esc(p.birthday)} · Age ${p.age} · ${esc(p.generation)} · ${esc(p.emoji)}</div>
          <div class="sig">✒ ${esc(p.signature)}</div>
        </div>
        <div class="palette">${p.palette.map(c => `<span class="swatch" style="background:${c}" title="${c}"></span>`).join('')}</div>
      </div>
      ${tags.length ? `<div class="tagrow">${tags.map(t => `<span class="tag">${esc(t)} <button class="tag-x" data-action="del-tag" data-tag="${esc(t)}" aria-label="Remove tag ${esc(t)}">×</button></span>`).join('')}</div>` : ''}
    </div>
    ${collapsible('Biography', p.biography.map(b => `<p>${esc(b)}</p>`).join(''), true)}
    ${collapsible('Personality Summary', `<p>${esc(p.personalitySummary)}</p>` + kvGrid([['Mood today', day.mood], ['Emotion today', day.emotion], ['Motivation today', day.motivation], ['Obstacle today', day.obstacle]]))}
    ${FIELD_GROUPS.map(([title, fields], i) => collapsible(title, kvGrid(fields.map(([k, f]) => [k, typeof f === 'function' ? f(p) : p[f]])), i === 0)).join('')}
    ${collapsible('Lists of Five', `
      <div class="fives">
        ${[['Strengths', p.strengths], ['Weaknesses', p.weaknesses], ['Goals', p.goals], ['Fears', p.fears],
           ['Favorite Activities', p.favoriteActivities], ['Vacation Activities', p.vacationActivities],
           ['Dream Destinations', p.dreamDestinations], ['Bucket List', p.bucketList]]
          .map(([k, arr]) => `<div><div class="cell-k mono">${k}</div>${listHTML(arr)}</div>`).join('')}
      </div>
      <blockquote class="today-quote">“${esc(p.favoriteQuote)}”<footer>Favorite quote</footer></blockquote>`)}
    ${collapsible('Notes (' + notes.length + ')', notes.length
      ? notes.map(n => `<article class="note"><div class="note-head mono muted">${new Date(n.updated).toLocaleString()} <button class="tag-x" data-action="del-note" data-note="${n.id}" aria-label="Delete note">×</button></div><textarea class="note-editor" data-note="${n.id}" rows="4" aria-label="Note text">${esc(n.text)}</textarea><div class="note-preview">${renderMarkdown(n.text)}</div></article>`).join('')
      : '<div class="empty">No notes on this file yet. Notes support Markdown and autosave as you type.</div>', notes.length > 0)}
    ${collapsible('If visiting this area today…', Views.placesFor(p), false)}`;
  },

  /* ----- PLACES ----- */
  placesFor(p, location) {
    const rng = rngFor(AV.config.seed + ':places:' + p.id + ':' + dateKey(new Date()) + ':' + (location || ''));
    const custom = Store.data.attractions && location &&
      Object.keys(Store.data.attractions).find(k => k.toLowerCase() === location.trim().toLowerCase());
    const pool = custom ? Store.data.attractions[custom] : DATA.genericPlaces;
    const picks = pickN(rng, pool, Math.min(6, pool.length));
    const why = [`fits a ${p.introExtro.toLowerCase()}`, `matches ${p.gender === 'Male' ? 'his' : 'her'} love of ${p.favoriteHobby.toLowerCase()}`,
      `pairs well with ${p.coffeeOrTea.toLowerCase()}`, `suits ${p.riskTolerance.toLowerCase()} risk tolerance`,
      `feels like ${p.favoriteWeather.toLowerCase()}`, `${p.favoriteOutdoor.toLowerCase()} energy`];
    return `${custom ? `<p class="hint">Using your imported attractions for <strong>${esc(custom)}</strong>.</p>`
        : location ? `<p class="hint muted">No local dataset imported for “${esc(location)}” — showing generic recommendations. Import an attractions JSON in Settings to personalize.</p>` : ''}
      <ul class="plain places-list">${picks.map((pl, i) => `<li><strong>${esc(pl)}</strong> <span class="muted">— ${esc(why[i % why.length])}</span></li>`).join('')}</ul>`;
  },
  places() {
    const id = AV.currentAliasId || mappingFor(new Date().getMonth() + 1, new Date().getDate(), AV.config.seed).male;
    const p = generateAlias(id, AV.config.seed, { full: true });
    return `
    <header class="page-head"><div class="eyebrow mono">PERSONALITY-BASED OUTINGS</div><h1>Places</h1></header>
    <div class="card"><div class="sub">If <strong>${esc(p.fullName)}</strong> <span class="muted">(№ ${String(id).padStart(6, '0')})</span> were visiting this area today…</div>
    <input id="placesBox" class="input" type="search" placeholder="Type a location — e.g. Sun City (optional)" aria-label="Location">
    <div id="placesOut">${Views.placesFor(p)}</div></div>
    <p class="hint muted">Tip: open any alias first and its personality drives these picks. Import a local attractions dataset in Settings → Data.</p>`;
  },
  runPlaces() {
    const id = AV.currentAliasId || mappingFor(new Date().getMonth() + 1, new Date().getDate(), AV.config.seed).male;
    const p = generateAlias(id, AV.config.seed, { full: true });
    const loc = document.getElementById('placesBox').value;
    document.getElementById('placesOut').innerHTML = Views.placesFor(p, loc);
  },

  /* ----- TAGS ----- */
  tags() {
    return `
    <header class="page-head"><div class="eyebrow mono">WHERE EACH ALIAS WAS USED</div><h1>Tags</h1></header>
    <input id="tagSearchBox" class="input" type="search" placeholder="Search tags — Costco, Library, Glasses Store…" aria-label="Search tags">
    <div id="tagResults">${Views.tagResultsHTML('')}</div>`;
  },
  tagResultsHTML(q) {
    const tags = Store.data.tags;
    const byTag = {};
    Object.keys(tags).forEach(id => tags[id].forEach(t => { (byTag[t] = byTag[t] || []).push(parseInt(id, 10)); }));
    const names = Object.keys(byTag).sort((a, b) => a.localeCompare(b)).filter(t => !q || t.toLowerCase().includes(q.toLowerCase()));
    if (!names.length) return `<div class="empty">${q ? 'No tags match.' : 'No tags yet. Open any alias and press “＋ Tag” to record where you used it — “Costco”, “Glasses Store”, “Hotel”…'}</div>`;
    return names.map(t => `<div class="card"><div class="cell-k mono">⌗ ${esc(t)} · ${byTag[t].length}</div>${byTag[t].map(aliasRowHTML).join('')}</div>`).join('');
  },
  renderTagResults(q) { document.getElementById('tagResults').innerHTML = Views.tagResultsHTML(q); },

  /* ----- NOTES ----- */
  notes() {
    return `
    <header class="page-head"><div class="eyebrow mono">MARKDOWN · AUTOSAVE · SEARCHABLE</div><h1>Notes</h1></header>
    <input id="noteSearchBox" class="input" type="search" placeholder="Search all notes…" aria-label="Search notes">
    <div id="notesList">${Views.notesListHTML('')}</div>`;
  },
  notesListHTML(q) {
    const notes = Store.data.notes;
    const items = [];
    Object.keys(notes).forEach(id => notes[id].forEach(n => {
      if (!q || n.text.toLowerCase().includes(q.toLowerCase())) items.push([parseInt(id, 10), n]);
    }));
    items.sort((a, b) => b[1].updated - a[1].updated);
    if (!items.length) return `<div class="empty">${q ? 'No notes match.' : 'No notes yet. Open any alias and press “＋ Note”.'}</div>`;
    return items.map(([id, n]) => {
      const c = generateAlias(id, AV.config.seed, { full: false });
      return `<div class="card"><button class="linklike" data-action="open" data-id="${id}">${esc(c.fullName)} <span class="mono muted">#${String(id).padStart(6, '0')}</span></button>
        <div class="note-preview">${renderMarkdown(n.text)}</div>
        <div class="mono muted">${new Date(n.updated).toLocaleString()}</div></div>`;
    }).join('');
  },
  renderNotesList(q) { document.getElementById('notesList').innerHTML = Views.notesListHTML(q); },

  /* ----- FAVORITES ----- */
  favorites() {
    const d = Store.data;
    const sec = (title, ids, empty) => `<div class="card"><div class="cell-k mono">${title}</div>${ids.length ? ids.map(aliasRowHTML).join('') : `<div class="empty">${empty}</div>`}</div>`;
    return `
    <header class="page-head"><div class="eyebrow mono">STARRED · PINNED · RECENT</div><h1>Favorites</h1></header>
    ${sec('⚑ PINNED', d.pinned, 'Pin aliases you use constantly.')}
    ${sec('★ FAVORITES', d.favorites, 'Star an alias from its file or the home card.')}
    ${sec('◷ RECENTLY VIEWED', d.recent.slice(0, 15), 'Aliases you open will appear here.')}`;
  },

  /* ----- STATISTICS ----- */
  stats() {
    return `
    <header class="page-head"><div class="eyebrow mono">DISTRIBUTIONS · SAMPLE OF 2,000 FILES + YOUR ACTIVITY</div><h1>Statistics</h1></header>
    <div id="statsOut" class="stats-grid"><div class="empty">Computing…</div></div>`;
  },
  drawStats() {
    setTimeout(() => {
      const out = document.getElementById('statsOut');
      if (!out) return; // user navigated away before compute finished
      const seed = AV.config.seed;
      const pool = ACL.restricted() ? ACL.list : null;
      const N = pool ? pool.length : 2000;
      const dist = { occupation: {}, birthYear: {}, food: {}, hobby: {}, color: {}, gender: {} };
      for (let i = 0; i < N; i++) {
        const id = pool ? pool[i] : 1 + ((xmur3(seed + ':sample:' + i)) % AV.config.datasetSize);
        const p = generateAlias(id, seed, { full: true });
        const bump = (k, v) => dist[k][v] = (dist[k][v] || 0) + 1;
        bump('occupation', p.occupation); bump('birthYear', Math.floor(p.birthYear / 10) * 10 + 's');
        bump('food', p.favoriteFood); bump('hobby', p.favoriteHobby); bump('color', p.favoriteColor); bump('gender', p.gender);
      }
      const d = Store.data;
      const tagUse = {};
      Object.values(d.tags).forEach(arr => arr.forEach(t => tagUse[t] = (tagUse[t] || 0) + 1));
      const mostViewed = Object.entries(d.viewCounts).sort((a, b) => b[1] - a[1]).slice(0, 8);
      const bars = (title, obj, top = 8) => {
        const rows = Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, top);
        const max = rows.length ? rows[0][1] : 1;
        return `<div class="card"><div class="cell-k mono">${title}</div>${rows.length ? rows.map(([k, v]) =>
          `<div class="bar-row"><span class="bar-lbl">${esc(k)}</span><span class="bar"><span class="bar-fill" style="width:${Math.max(4, 100 * v / max)}%"></span></span><span class="mono muted">${v}</span></div>`).join('') : '<div class="empty">Nothing yet.</div>'}</div>`;
      };
      out.innerHTML =
        bars('OCCUPATION', dist.occupation) + bars('BIRTH DECADE', dist.birthYear) + bars('FAVORITE FOOD', dist.food) +
        bars('FAVORITE HOBBY', dist.hobby) + bars('FAVORITE COLOR', dist.color) + bars('GENDER (SAMPLE)', dist.gender, 2) +
        bars('TAG USAGE', tagUse) +
        `<div class="card"><div class="cell-k mono">MOST VIEWED</div>${mostViewed.length ? mostViewed.map(([id]) => aliasRowHTML(parseInt(id, 10))).join('') : '<div class="empty">Open some files first.</div>'}</div>` +
        `<div class="card"><div class="cell-k mono">RECENTLY VIEWED</div>${d.recent.slice(0, 8).map(aliasRowHTML).join('') || '<div class="empty">Nothing yet.</div>'}</div>` +
        `<div class="card"><div class="cell-k mono">FAVORITES</div>${d.favorites.slice(0, 8).map(aliasRowHTML).join('') || '<div class="empty">Nothing yet.</div>'}</div>`;
    }, 30);
  },

  /* ----- SETTINGS ----- */
  settings() {
    const s = Store.data.settings;
    return `
    <header class="page-head"><div class="eyebrow mono">LOCAL ONLY · NOTHING LEAVES THIS DEVICE</div><h1>Settings</h1></header>
    ${collapsible('Appearance', `
      <div class="btnrow">
        <button class="btn ${s.theme === 'dark' ? 'primary' : ''}" data-action="theme" data-v="dark">Dark mode</button>
        <button class="btn ${s.theme === 'light' ? 'primary' : ''}" data-action="theme" data-v="light">Light mode</button>
      </div>
      <div class="cell-k mono" style="margin-top:14px">ACCENT</div>
      <div class="btnrow">${Object.keys(ACCENTS).map(a =>
        `<button class="btn accent-btn ${s.accent === a ? 'primary' : ''}" data-action="accent" data-v="${a}"><span class="swatch" style="background:${ACCENTS[a]}"></span>${a}</button>`).join('')}</div>`, true)}
    ${ACL.isAdmin() ? collapsible('Email rotation', `
      <p>Optional monthly rotating alias email shown on the Home card. Month <span class="mono">m</span> uses address <span class="mono">list[(m − 1) % length]</span> — with six addresses, January–June map in order and July–December repeat the cycle. Local clock only; never sent anywhere.</p>
      <div class="btnrow"><input id="emailRotInput" class="input" style="min-width:min(560px,100%)" value="${esc((AV.config.emailRotation || []).join(', '))}" placeholder="email1@example.com, email2@example.com, …" aria-label="Comma-separated email rotation">
      <button class="btn" data-action="save-email-rotation">Save rotation</button>
      <button class="btn" data-action="clear-email-rotation">Disable</button></div>
      <p class="hint muted">Comma-separated, any length. Use addresses that belong to you (e.g. provider aliases that forward to your real inbox).</p>`, true) : ''}
    ${ACL.isAdmin() ? collapsible('Dataset & Seed', `
      <p>The entire 100,000-person dataset and the day→alias mapping are derived from this seed. Changing it regenerates <strong>everything</strong> permanently and irreversibly re-maps every date. Your tags, notes, and favorites keep their alias numbers but those numbers will describe different people.</p>
      <div class="btnrow"><input id="seedInput" class="input" style="max-width:320px" value="${esc(AV.config.seed)}" aria-label="Seed">
      <button class="btn danger" data-action="change-seed">Change seed & regenerate</button></div>`, true) : ''}
    ${ACL.user ? collapsible('Account', `
      <p class="muted">Signed in as <strong>${esc(ACL.user ? ACL.user.username : '')}</strong>. Changing your password signs out every session of this account, including this one.</p>
      <div class="btnrow"><button class="btn" data-action="change-own-password">Change my password</button></div>`, true) : ''}
    ${collapsible('Data', `
      <div class="btnrow">
        <button class="btn" data-action="export">Export JSON</button>
        <button class="btn" data-action="import">Import JSON</button>
        <button class="btn" data-action="backup">Download backup</button>
        <button class="btn" data-action="restore">Restore backup</button>
        <button class="btn" data-action="import-attractions">Import attractions dataset</button>
        <button class="btn danger" data-action="reset">Reset everything</button>
      </div>
      <p class="hint muted">Export/backup includes settings, seed, tags, notes, favorites, view history, and any imported attractions. Attractions format: <span class="mono">{"Sun City": ["Museum of the Desert", "…"]}</span></p>
      <input type="file" id="fileInput" accept="application/json" hidden>`, true)}`;
  },

  /* ----- ADMIN DASHBOARD (admins only; route() already blocks others) ----- */
  admin() {
    if (!ACL.isAdmin() || typeof Users === 'undefined') return `<div class="empty">Admin access required.</div>`;
    const users = Users.all();
    const fmt = (t) => t ? new Date(t).toLocaleString() : '—';
    const rows = users.map(u => `
      <div class="admin-row ${u.role}">
        <div class="admin-cell">
          <div class="admin-name">${esc(u.username)} ${u.role === 'admin' ? '<span class="pill mono">ADMIN</span>' : ''}</div>
          <div class="muted hint">${u.role === 'admin' ? 'Full dataset · email system · user management'
            : esc(`${u.gender} dataset · ${u.fullDataset ? 'FULL 100k access' : (u.datasetSize || 366) + ' aliases'}`)}</div>
          <div class="muted hint mono">created ${esc(fmt(u.created))} · last login ${esc(fmt(u.lastLogin))}</div>
        </div>
        ${u.role === 'standard' ? `<div class="btnrow admin-actions">
          <button class="btn small" data-action="admin-reset-pw" data-uid="${esc(u.id)}">Reset password (PIN)</button>
          <button class="btn small" data-action="admin-toggle-full" data-uid="${esc(u.id)}">${u.fullDataset ? 'Restrict to slice' : 'Grant full dataset'}</button>
          <button class="btn small" data-action="admin-toggle-gender" data-uid="${esc(u.id)}">Switch to ${u.gender === 'male' ? 'female' : 'male'}</button>
          <button class="btn small danger" data-action="admin-delete-user" data-uid="${esc(u.id)}">Delete</button>
        </div>` : ''}
      </div>`).join('');
    const log = Users.data.log.slice(0, 40).map(e =>
      `<div class="log-row mono"><span class="muted">${esc(new Date(e.t).toLocaleString())}</span> · ${esc(e.event)} · ${esc(e.detail)}</div>`).join('');
    return `
    <header class="page-head"><div class="eyebrow mono">LOCAL ACCOUNTS · ROLE-BASED ACCESS · AUDIT LOG</div><h1>Admin</h1></header>
    <p class="fineprint">Honest scope: this is frontend-only access control. It keeps casual users out of each other’s data and the full dataset — it cannot stop someone with DevTools or filesystem access to this machine.</p>
    ${collapsible('Accounts (' + users.length + ')', `<div class="admin-list">${rows}</div>`, true)}
    ${collapsible('Create standard user', `
      <div class="admin-form">
        <label class="cell-k mono" for="nuName">USERNAME</label>
        <input id="nuName" class="input" autocomplete="off" spellcheck="false">
        <label class="cell-k mono" for="nuPass">PASSWORD (8+ CHARS)</label>
        <input id="nuPass" class="input" type="password" autocomplete="new-password">
        <label class="cell-k mono">DATASET</label>
        <div class="btnrow">
          <select id="nuGender" class="input" style="max-width:160px" aria-label="Gender dataset">
            <option value="male">Male aliases</option><option value="female">Female aliases</option>
          </select>
          <input id="nuSize" class="input" type="number" min="366" max="1000" value="366" style="max-width:120px" aria-label="Dataset size (366–1000)">
          <span class="muted hint">366–1000 aliases · deterministic slice, always includes their 366 daily calendar aliases</span>
        </div>
        <div class="btnrow"><button class="btn primary" data-action="admin-create-user">Create account</button></div>
        <p class="hint muted">Standard accounts get tags, notes, favorites, and search within their slice. No email system, no seed control, no admin panel. Only one admin can exist.</p>
      </div>`, true)}
    ${collapsible('Session & security log (last 40 of ' + Users.data.log.length + ')', `<div class="log-list">${log || '<div class="muted">No events yet.</div>'}</div>
      <div class="btnrow"><button class="btn small danger" data-action="admin-clear-log">Clear log</button></div>`, false)}`;
  },

  /* ----- ABOUT ----- */
  about() {
    return `
    <header class="page-head"><div class="eyebrow mono">VERSION 1.0 · 100% OFFLINE</div><h1>About Alias Vault</h1></header>
    <div class="card">
      <p><strong>Alias Vault</strong> is a fictional identity file cabinet. Every calendar day maps permanently to one male and one female fictional persona out of a fixed set of 100,000 — so the alias you used at the glasses store in March is still there, unchanged, years later.</p>
      <p>Everything is generated deterministically from your seed and stored on this device. No servers, no accounts, no analytics, no network requests — it works from a plain <span class="mono">index.html</span>.</p>
      <p><strong>Intended use:</strong> low-stakes everyday privacy and fun. A name for the coffee cup, a rewards account, a travel persona, a person-of-the-day.</p>
      <p><strong>Never</strong> use aliases for fraud, impersonation, or anywhere accuracy is required or expected: legal, banking, employment, medical, insurance, government, or law-enforcement contexts. Every person in this vault is fictional.</p>
      <div class="cell-k mono" style="margin-top:12px">KEYBOARD SHORTCUTS</div>
      ${kvGrid([['/', 'Jump to search'], ['h', 'Home'], ['c', 'Calendar'], ['f', 'Favorites'], ['g', 'Toggle male/female on Home'], ['t', 'Toggle dark/light']])}
    </div>`;
  }
};

/* =========================================================================
 * SECTION 11 — ACTIONS (event handlers, delegated from UI.onClick)
 * ========================================================================= */
const Actions = {
  'open': (id) => { AV.currentAliasId = id; UI.go('alias', id); },
  'gender': (_, el) => { AV.homeGender = el.dataset.g; UI.renderView(); },
  'cal-month': (_, el) => { AV.calMonth = parseInt(el.dataset.m, 10); UI.renderView(); },
  'more-nav': () => {
    const sheet = document.getElementById('sheet');
    if (!sheet.hidden) { sheet.hidden = true; return; }
    sheet.innerHTML = `<div class="sheet-inner">${navFor().slice(5).map(([id, label, icon]) =>
      `<button class="nav-btn" data-nav="${id}"><span class="nav-icon">${icon}</span><span class="nav-label">${label}</span></button>`).join('')}</div>`;
    sheet.hidden = false;
    sheet.onclick = (e) => { if (e.target === sheet || e.target.closest('[data-nav]')) sheet.hidden = true; };
  },
  'copy-name': (id) => { const c = generateAlias(id, AV.config.seed, { full: false }); copyText(c.firstName + ' ' + c.lastName, `Copied “${c.firstName} ${c.lastName}”`); },

  /* ---------- auth & admin actions (no-ops when auth modules absent) ---------- */
  'logout': () => {
    if (typeof Session === 'undefined') return;
    if (typeof Users !== 'undefined' && ACL.user) Users.audit('logout', ACL.user.username);
    Session.destroy();
    location.hash = ''; location.reload();
  },
  'change-own-password': async () => {
    if (!ACL.user || typeof Users === 'undefined') return;
    const cur = prompt('Current password:');
    if (cur == null) return;
    if (!(await Users.verifyPassword(Users.byId(ACL.user.id), cur))) return UI.toast('Wrong current password');
    const nw = prompt('New password (8+ characters — long passphrases welcome):');
    if (nw == null) return;
    try {
      await Users.setPassword(ACL.user.id, nw);
      UI.toast('Password changed — signing out');
      setTimeout(() => Actions['logout'](), 900); // pwVersion bump invalidated this session too
    } catch (e) { UI.toast(e.message); }
  },
  'admin-create-user': async () => {
    if (!ACL.isAdmin() || typeof Users === 'undefined') return;
    const name = document.getElementById('nuName'), pass = document.getElementById('nuPass');
    const gender = document.getElementById('nuGender'), size = document.getElementById('nuSize');
    try {
      await Users.createStandard({ username: name.value, password: pass.value, gender: gender.value, datasetSize: size.value });
      pass.value = ''; UI.renderView(); UI.toast('Account created');
    } catch (e) { UI.toast(e.message); }
  },
  'admin-delete-user': (_, el) => {
    if (!ACL.isAdmin() || typeof Users === 'undefined') return;
    const u = Users.byId(el.dataset.uid);
    if (!u) return;
    if (!confirm(`Delete account “${u.username}”? Their tags/notes stay in this browser under their own storage key until you reset it.`)) return;
    try { Users.remove(u.id); UI.renderView(); UI.toast('Account deleted'); } catch (e) { UI.toast(e.message); }
  },
  'admin-reset-pw': async (_, el) => {
    if (!ACL.isAdmin() || typeof Users === 'undefined') return;
    const u = Users.byId(el.dataset.uid);
    if (!u) return;
    const pin = prompt('Admin PIN:');
    if (pin == null) return;
    if (!(await Users.verifyPin(pin))) { Users.audit('pin.failed', 'password reset for ' + u.username); return UI.toast('Wrong PIN'); }
    const nw = prompt(`New password for ${u.username} (8+ characters):`);
    if (nw == null) return;
    try {
      await Users.setPassword(u.id, nw); // bumps pwVersion → all their sessions die
      UI.toast(`Password reset for ${u.username}`);
    } catch (e) { UI.toast(e.message); }
  },
  'admin-toggle-full': (_, el) => {
    if (!ACL.isAdmin() || typeof Users === 'undefined') return;
    const u = Users.byId(el.dataset.uid);
    if (u) { Users.setUserFlag(u.id, 'fullDataset', !u.fullDataset); UI.renderView(); UI.toast('Dataset access updated'); }
  },
  'admin-toggle-gender': (_, el) => {
    if (!ACL.isAdmin() || typeof Users === 'undefined') return;
    const u = Users.byId(el.dataset.uid);
    if (u) { Users.setUserFlag(u.id, 'gender', u.gender === 'male' ? 'female' : 'male'); UI.renderView(); UI.toast('Gender dataset switched'); }
  },
  'admin-clear-log': () => {
    if (!ACL.isAdmin() || typeof Users === 'undefined') return;
    if (!confirm('Clear the local security log?')) return;
    Users.data.log = []; Users.save(); UI.renderView(); UI.toast('Log cleared');
  },
  'copy-email': (id, btn) => {
    const email = emailForMonth(new Date().getMonth() + 1, AV.config);
    if (!email) return UI.toast('No alias emails configured');
    copyText(email, 'Copied ' + email);
    if (btn) { btn.classList.add('copied'); setTimeout(() => btn.classList.remove('copied'), 1400); }
  },
  'copy-alias': (id) => {
    const p = generateAlias(id, AV.config.seed, { full: true });
    copyText(`${p.fullName}\nAlias #${String(p.id).padStart(6, '0')}\n${p.birthday} (age ${p.age})\n${p.occupation} — ${p.city}, ${p.state}`, 'Alias copied');
  },
  'print-card': () => { document.body.classList.add('print-card-only'); window.print(); setTimeout(() => document.body.classList.remove('print-card-only'), 500); },
  'fav': (id) => {
    const f = Store.data.favorites, i = f.indexOf(id);
    i >= 0 ? f.splice(i, 1) : f.unshift(id);
    Store.save(); UI.renderView(); UI.toast(i >= 0 ? 'Removed from favorites' : 'Added to favorites');
  },
  'pin': (id) => {
    const f = Store.data.pinned, i = f.indexOf(id);
    i >= 0 ? f.splice(i, 1) : f.unshift(id);
    Store.save(); UI.renderView(); UI.toast(i >= 0 ? 'Unpinned' : 'Pinned');
  },
  'add-tag': (id) => {
    const t = prompt('Tag this alias (where did you use it?)\ne.g. Costco, Glasses Store, Hotel');
    if (!t || !t.trim()) return;
    const arr = Store.data.tags[id] = Store.data.tags[id] || [];
    if (!arr.includes(t.trim())) arr.push(t.trim());
    Store.save(); UI.renderView(); UI.toast('Tagged');
  },
  'del-tag': (id, el) => {
    const arr = Store.data.tags[id] || [];
    const i = arr.indexOf(el.dataset.tag);
    if (i >= 0) arr.splice(i, 1);
    if (!arr.length) delete Store.data.tags[id];
    Store.save(); UI.renderView();
  },
  'add-note': (id) => {
    const arr = Store.data.notes[id] = Store.data.notes[id] || [];
    arr.unshift({ id: Date.now().toString(36), text: '', created: Date.now(), updated: Date.now() });
    Store.save(); UI.renderView();
    setTimeout(() => { const ed = document.querySelector('.note-editor'); if (ed) ed.focus(); }, 60);
  },
  'del-note': (id, el) => {
    if (!confirm('Delete this note?')) return;
    const arr = Store.data.notes[id] || [];
    Store.data.notes[id] = arr.filter(n => n.id !== el.dataset.note);
    if (!Store.data.notes[id].length) delete Store.data.notes[id];
    Store.save(); UI.renderView();
  },
  autosaveNote(ta) {
    const id = AV.currentAliasId, nid = ta.dataset.note;
    const n = (Store.data.notes[id] || []).find(x => x.id === nid);
    if (!n) return;
    n.text = ta.value; n.updated = Date.now();
    const prev = ta.parentElement.querySelector('.note-preview');
    if (prev) prev.innerHTML = renderMarkdown(n.text);
    clearTimeout(Actions._nt); Actions._nt = setTimeout(() => Store.save(), 350);
  },
  'theme': (_, el) => { Store.data.settings.theme = el.dataset.v; Store.save(); UI.applyTheme(); UI.renderView(); },
  'toggleTheme': () => { Store.data.settings.theme = Store.data.settings.theme === 'dark' ? 'light' : 'dark'; Store.save(); UI.applyTheme(); },
  'accent': (_, el) => { Store.data.settings.accent = el.dataset.v; Store.save(); UI.applyTheme(); UI.renderView(); },
  'save-email-rotation': () => {
    if (!ACL.isAdmin()) return;
    const raw = document.getElementById('emailRotInput').value;
    const list = raw.split(',').map(s => s.trim()).filter(Boolean);
    if (list.some(e => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))) return UI.toast('One or more entries don’t look like email addresses');
    Store.data.config.emailRotation = list; AV.config = Store.data.config; Store.save();
    UI.toast(list.length ? `Rotation saved — ${list.length} address(es)` : 'Rotation cleared');
  },
  'clear-email-rotation': () => {
    if (!ACL.isAdmin()) return;
    Store.data.config.emailRotation = []; AV.config = Store.data.config; Store.save();
    UI.renderView(); UI.toast('Email rotation disabled');
  },
  'change-seed': () => {
    if (!ACL.isAdmin()) return UI.toast('Only the admin can change the seed');
    const v = document.getElementById('seedInput').value.trim();
    if (!v) return UI.toast('Seed cannot be empty');
    if (v === AV.config.seed) return UI.toast('That is already the current seed');
    if (!confirm(`Regenerate the ENTIRE dataset with seed “${v}”?\n\nEvery alias and every date mapping changes permanently. This cannot be undone unless you remember the old seed.`)) return;
    Store.data.config.seed = v; AV.config = Store.data.config;
    Store.save();
    const st = document.getElementById('seedTag'); if (st) st.textContent = v;
    ACL.init(ACL.user); Index.start();
    UI.toast('Dataset regenerated from new seed');
    UI.renderView();
  },
  'export': () => Actions._download('alias-vault-export.json'),
  'backup': () => Actions._download('alias-vault-backup-' + dateKey(new Date()) + '.json'),
  _download(name) {
    const blob = new Blob([JSON.stringify(Store.data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    UI.toast('Downloaded ' + name);
  },
  'import': () => Actions._upload('full'),
  'restore': () => Actions._upload('full'),
  'import-attractions': () => Actions._upload('attractions'),
  _upload(mode) {
    const inp = document.getElementById('fileInput');
    inp.onchange = () => {
      const f = inp.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const obj = JSON.parse(r.result);
          if (mode === 'attractions') {
            Store.data.attractions = obj; Store.save();
            UI.toast('Attractions imported for ' + Object.keys(obj).length + ' location(s)');
          } else {
            if (!obj.config || !obj.settings) throw new Error('Not an Alias Vault file');
            Store.data = Object.assign(Store.defaults(), obj);
            AV.config = Store.data.config; Store.save();
            UI.applyTheme(); ACL.init(ACL.user); Index.start(); UI.renderShell(); UI.route();
            UI.toast('Import complete');
          }
        } catch (e) { UI.toast('Import failed: ' + e.message); }
      };
      r.readAsText(f);
      inp.value = '';
    };
    inp.click();
  },
  'reset': () => {
    if (!confirm('Reset EVERYTHING? Tags, notes, favorites, settings, and seed all return to defaults. Consider downloading a backup first.')) return;
    Store.reset(); AV.config = Store.data.config;
    UI.applyTheme(); ACL.init(ACL.user); Index.start(); UI.renderShell(); UI.route();
    UI.toast('Vault reset to defaults');
  },
  toggleTheme() { Actions['toggleTheme'](); }
};

/* =========================================================================
 * SECTION 12 — BOOT
 * Also exports the pure core for Node tooling (generating aliases.json /
 * mapping.json and running determinism tests).
 * ========================================================================= */
if (typeof window !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    const boot = (user) => {
      Store.load();
      AV.config = Store.data.config;
      /* Standard users always run against the vault-wide (admin) config:
       * their own blob holds tags/notes/prefs, but seed + dataset settings
       * come from the global key so everyone sees the same 100k universe. */
      if (user && user.role === 'standard') {
        try {
          const g = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
          if (g && g.config) AV.config = Store.data.config = Object.assign({}, DEFAULT_CONFIG, g.config);
        } catch (e) { /* keep defaults */ }
      }
      ACL.init(user || null);
      UI.init();
      Index.start(); // background: never blocks first paint
    };
    if (typeof AuthGate !== 'undefined' && typeof Users !== 'undefined' && typeof Session !== 'undefined') {
      AuthGate.start(boot); // setup / login / valid session → boot
    } else {
      boot(null); // auth modules absent (e.g. tooling harness): open vault
    }
  });
} else if (typeof module !== 'undefined') {
  module.exports = { DATA, DEFAULT_CONFIG, generateAlias, mappingFor, buildFullMapping, emailForMonth, dailyFlavor, xmur3, AVRef: AV };
}
