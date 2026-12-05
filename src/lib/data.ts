import type { ImgKey } from "./images";

export const business = {
  name: "Dream Planet Travel Agency",
  tagline: "Travel for your soul",
  address: "Unique Empire, Shop No. 16, Tirupati Nagar Phase No. 1, Virar West – 401303, Maharashtra",
  phones: ["8390880831", "8983269562", "8850796538"],
  email: "info@dreamplanettravel.in",
  website: "www.dreamplanettravel.in",
  whatsapp: "918390880831",
};

export const services = [
  "Domestic & International Tours", "Group Tours", "Corporate Tours",
  "Customized Holidays", "Flight & Travel Ticketing", "Forex",
];

export type Region = "domestic" | "international";
export type Destination = { slug: string; name: string; region: Region; country: string; image: ImgKey; mood: string; blurb: string; bestTime: string };

export const destinations: Destination[] = [
  { slug: "kashmir", name: "Kashmir", region: "domestic", country: "India", image: "kashmir", mood: "Paradise on earth", bestTime: "Mar – Oct", blurb: "Shikaras gliding across Dal Lake, saffron fields and meadows rolling up to Himalayan snow." },
  { slug: "maldives", name: "Maldives", region: "international", country: "Maldives", image: "maldives", mood: "Barefoot luxury", bestTime: "Nov – Apr", blurb: "Overwater villas, impossible blues and evenings that end with the sound of the sea." },
  { slug: "bali", name: "Bali", region: "international", country: "Indonesia", image: "bali", mood: "Island of the gods", bestTime: "Apr – Oct", blurb: "Emerald rice terraces, temple ceremonies and cliffside sunsets over the Indian Ocean." },
  { slug: "switzerland", name: "Switzerland", region: "international", country: "Switzerland", image: "switzerland", mood: "Alpine romance", bestTime: "May – Sep", blurb: "Scenic trains, glacier lakes and chocolate-box villages beneath the Alps." },
  { slug: "dubai", name: "Dubai", region: "international", country: "UAE", image: "dubai", mood: "Desert & skyline", bestTime: "Nov – Mar", blurb: "Golden dunes, a skyline that touches the clouds and nights on a dhow along the Marina." },
  { slug: "thailand", name: "Thailand", region: "international", country: "Thailand", image: "thailand", mood: "Islands & smiles", bestTime: "Nov – Apr", blurb: "Longtail boats, limestone cliffs, street food and island-hopping in the Andaman Sea." },
  { slug: "andaman", name: "Andaman", region: "domestic", country: "India", image: "andaman", mood: "India's blue edge", bestTime: "Oct – May", blurb: "White-sand beaches, coral reefs and forests that run right down to the water." },
  { slug: "rajasthan", name: "Rajasthan", region: "domestic", country: "India", image: "rajasthan", mood: "Royal heritage", bestTime: "Oct – Mar", blurb: "Forts, palaces and pink-city bazaars, with sacred temples a short drive away." },
  { slug: "kerala", name: "Kerala", region: "domestic", country: "India", image: "kerala", mood: "God's own country", bestTime: "Sep – Mar", blurb: "Misty tea hills, spice plantations and slow houseboat days on the backwaters." },
];

export type Category = "Honeymoon" | "Family" | "Adventure" | "Luxury" | "Group" | "Corporate" | "Spiritual";
export type Day = { title: string; text: string };
export type Pkg = {
  slug: string; title: string; destination: string; image: ImgKey; gallery: ImgKey[];
  nights: number; days: number; price: number; priceNote: string; category: Category;
  popularity: number; summary: string; highlights: string[]; itinerary: Day[];
  inclusions: string[]; exclusions: string[]; info: string[]; fromItinerary?: boolean;
  /** Departure city slugs this journey can be booked from (see departureCities below). */
  departures?: string[];
};

export const packages: Pkg[] = [
  {
    slug: "dubai-abu-dhabi-group-tour", title: "Dubai with Abu Dhabi", destination: "dubai", image: "dubai", gallery: ["dubai", "group", "hero"],
    nights: 5, days: 6, price: 123000, priceNote: "per person, all-inclusive with return airfare from Mumbai", category: "Group", popularity: 98, fromItinerary: true, departures: ["mumbai", "pune", "delhi", "bengaluru", "hyderabad"],
    summary: "A tour-leader-led group journey from Mumbai — Burj Khalifa, desert safari, Miracle Garden and the Sheikh Zayed Grand Mosque.",
    highlights: ["Marina Dhow Cruise with dinner", "Burj Khalifa 124th floor", "Desert safari & BBQ dinner", "Abu Dhabi city tour & BAPS Mandir"],
    itinerary: [
      { title: "Arrival in Dubai · Marina Dhow Cruise", text: "Arrive at Dubai International Airport, meet our representative and transfer to the hotel for lunch and check-in. In the evening, cruise the Dubai Marina on a dhow with dinner and skyline views." },
      { title: "Dubai City Tour · Burj Khalifa", text: "Half-day city tour with an English-speaking guide, then Dubai Mall. After lunch, rise to the Burj Khalifa 124th floor (non-prime hours). Dinner served." },
      { title: "Miracle Garden", text: "Morning at leisure. After lunch, explore the floral displays and installations of Dubai Miracle Garden. Return for dinner." },
      { title: "Desert Safari", text: "A relaxed morning, then after lunch head into the dunes for a standard desert safari followed by a BBQ dinner." },
      { title: "Dubai Frame", text: "Morning at leisure, lunch, and a visit to the iconic Dubai Frame. Dinner served." },
      { title: "Abu Dhabi · Departure", text: "Check out and drive to Abu Dhabi for a guided city tour including Sheikh Zayed Grand Mosque and BAPS Mandir (closed Mondays). Dinner before departure from Abu Dhabi International Airport." },
    ],
    inclusions: ["Return airfare from Mumbai (BOM)", "5 nights in a 4-star hotel", "Daily breakfast, lunch & dinner as per programme", "Marina Dhow Cruise with dinner", "Burj Khalifa 124th floor – non-prime", "Miracle Garden & Dubai Frame tickets", "Desert safari with BBQ dinner", "Abu Dhabi city tour, Grand Mosque & BAPS Mandir", "Transfers by 35-seater coach", "UAE tourist visa & VAT", "Tour leader from Mumbai"],
    exclusions: ["Personal expenses such as laundry, calls and shopping", "Meals or services not mentioned", "Optional activities and excursions", "Expenses from unforeseen circumstances"],
    info: ["Hotel options: Tamr Inn, Ramada Plaza or Reaya Creek (4-star), subject to availability", "BAPS Mandir is closed on Mondays", "Flight schedules and baggage as per confirmed tickets", "Final travel documents shared before departure"],
  },
  {
    slug: "kerala-gods-own-country", title: "Kerala — God's Own Country", destination: "kerala", image: "kerala", gallery: ["kerala", "bali", "andaman"],
    nights: 5, days: 6, price: 71500, priceNote: "package cost incl. GST (breakfast plan); ₹78,000 with breakfast & dinner", category: "Family", popularity: 92, fromItinerary: true, departures: ["mumbai", "pune", "kochi", "bengaluru", "chennai", "hyderabad"],
    summary: "Misty Munnar, wildlife at Thekkady, a night on an Alleppey houseboat and the beaches of Kovalam.",
    highlights: ["Munnar tea gardens & Eravikulam", "Periyar lake boat safari", "Premium houseboat night", "Kovalam beach"],
    itinerary: [
      { title: "Arrival · Transfer to Munnar", text: "Meet your driver and drive to Munnar past Valara and Cheeyappara waterfalls, with an optional spice plantation stop. Evening at leisure." },
      { title: "Munnar Sightseeing", text: "Mattupetty Dam, Echo Point, tea gardens and a tea museum, then Eravikulam National Park (subject to availability)." },
      { title: "Munnar to Thekkady", text: "Scenic drive to Thekkady. Optional Periyar Wildlife Sanctuary visit and boat safari on Periyar Lake." },
      { title: "Alleppey Houseboat", text: "Board a one-bedroom premium houseboat and cruise palm-fringed canals with all meals on board." },
      { title: "Alleppey to Kovalam", text: "Disembark and drive to Kovalam for an evening by the sea." },
      { title: "Departure from Trivandrum", text: "Transfer to Trivandrum airport with memories of God's Own Country." },
    ],
    inclusions: ["Hotels: Monsoon Grande, Periyar Meadows, Premium Houseboat, Jasmine Palace", "Meal plan as selected (CP or MAP); all meals on houseboat", "AC sedan, 1,040 km blocked", "GST"],
    exclusions: ["Optional activities and sightseeing not mentioned", "Entry tickets and boating fees", "Personal expenses"],
    info: ["Eravikulam and Periyar entries are subject to availability — booking in advance is recommended", "Confirm passenger count and whether the cost is per person or per booking before payment"],
  },
  {
    slug: "jaipur-khatu-shyam-ji", title: "Jaipur with Khatu Shyam Ji Darshan", destination: "rajasthan", image: "rajasthan", gallery: ["rajasthan", "group", "hero"],
    nights: 3, days: 4, price: 17000, priceNote: "per adult · ₹12,000 per child", category: "Spiritual", popularity: 90, fromItinerary: true, departures: ["jaipur", "delhi", "mumbai", "ahmedabad"],
    summary: "Divine blessings at Khatu Shyam Ji combined with the royal heritage of the Pink City.",
    highlights: ["Khatu Shyam Ji darshan & Shyam Kund", "Amber Fort, City Palace, Hawa Mahal", "Birla Mandir & bazaars", "Private AC Ertiga"],
    itinerary: [
      { title: "Arrival · Evening Exploration", text: "Transfer to the hotel. In the evening, visit Birla Mandir, see Hawa Mahal and wander Johari and Bapu Bazaar." },
      { title: "Royal Jaipur", text: "Amber Fort (optional jeep or elephant ride), Jal Mahal, City Palace and Jantar Mantar." },
      { title: "Khatu Shyam Ji Darshan", text: "Early drive to Khatu Shyam Ji Temple, about 80 km away. Seek blessings, visit Shyam Kund and return to Jaipur by evening." },
      { title: "Departure", text: "After breakfast, transfer to Jaipur railway station or airport." },
    ],
    inclusions: ["3 nights at Hotel Cygnette Park BL (4-star category)", "Daily breakfast and dinner", "Quad-sharing room", "Private AC vehicle incl. tolls, parking, fuel and driver allowance", "Arrival & departure assistance", "Hotel taxes"],
    exclusions: ["Monument entry, camera and guide fees", "Other meals", "Personal expenses, tips, porterage", "Travel insurance", "Adventure activities"],
    info: ["50% advance at booking, balance 20 days before departure", "Full payment required against train or flight bookings"],
  },
  { slug: "kashmir-paradise-escape", title: "Kashmir Paradise Escape", destination: "kashmir", image: "kashmir", gallery: ["kashmir", "switzerland", "adventure"], nights: 5, days: 6, price: 32900, priceNote: "indicative, per person", category: "Honeymoon", popularity: 95, departures: ["mumbai", "delhi", "ahmedabad", "bengaluru", "hyderabad", "kolkata", "pune", "jaipur"],
    summary: "Houseboat nights on Dal Lake, Gulmarg gondola rides and the valleys of Pahalgam and Sonamarg.", highlights: ["Dal Lake houseboat", "Gulmarg gondola", "Pahalgam valleys", "Shikara at sunset"],
    itinerary: [{ title: "Srinagar arrival", text: "Check in to a houseboat and take a sunset shikara ride." }, { title: "Gulmarg", text: "Gondola ride over meadows and snowfields." }, { title: "Pahalgam", text: "Betaab, Aru and Chandanwari valleys." }, { title: "Pahalgam leisure", text: "Riverside walks and pony rides." }, { title: "Sonamarg", text: "Day trip to the meadow of gold." }, { title: "Departure", text: "Mughal gardens and transfer to the airport." }],
    inclusions: ["Hotels & houseboat", "Breakfast and dinner", "Private cab"], exclusions: ["Airfare", "Gondola tickets", "Pony rides"], info: ["Sample package — final itinerary shared on enquiry"] },
  { slug: "maldives-overwater-retreat", title: "Maldives Overwater Retreat", destination: "maldives", image: "maldives", gallery: ["maldives", "honeymoon", "andaman"], nights: 4, days: 5, price: 89900, priceNote: "indicative, per person", category: "Luxury", popularity: 88, departures: ["mumbai", "delhi", "bengaluru", "chennai", "kochi", "hyderabad"],
    summary: "Seaplane arrivals, a water villa above the lagoon and reef snorkelling at your doorstep.", highlights: ["Water villa", "Speedboat transfers", "Sandbank picnic", "Snorkelling"],
    itinerary: [{ title: "Arrival in Malé", text: "Speedboat to your island resort." }, { title: "Lagoon day", text: "Snorkel the house reef." }, { title: "Sandbank picnic", text: "A private stretch of sand in the ocean." }, { title: "Spa & sunset", text: "Unwind and toast the sunset." }, { title: "Departure", text: "Transfer back to Malé." }],
    inclusions: ["Resort stay", "Meal plan as selected", "Transfers"], exclusions: ["Airfare", "Green tax"], info: ["Sample package — final itinerary shared on enquiry"] },
  { slug: "bali-soul-journey", title: "Bali Soul Journey", destination: "bali", image: "bali", gallery: ["bali", "honeymoon", "thailand"], nights: 6, days: 7, price: 54900, priceNote: "indicative, per person", category: "Honeymoon", popularity: 86, departures: ["mumbai", "delhi", "bengaluru", "chennai", "kolkata"],
    summary: "Ubud rice terraces, Uluwatu cliffs, Nusa Penida and a candlelit beach dinner.", highlights: ["Ubud swing & terraces", "Uluwatu sunset", "Nusa Penida", "Private pool villa"],
    itinerary: [{ title: "Arrival", text: "Transfer to your villa." }, { title: "Ubud", text: "Terraces, temples and monkey forest." }, { title: "Kintamani", text: "Volcano views." }, { title: "Nusa Penida", text: "Kelingking beach." }, { title: "Uluwatu", text: "Kecak dance at sunset." }, { title: "Leisure", text: "Spa or beach clubs." }, { title: "Departure", text: "Airport transfer." }],
    inclusions: ["Hotels", "Breakfast", "Private transfers"], exclusions: ["Airfare", "Visa on arrival"], info: ["Sample package — final itinerary shared on enquiry"] },
  { slug: "swiss-alpine-romance", title: "Swiss Alpine Romance", destination: "switzerland", image: "switzerland", gallery: ["switzerland", "kashmir", "hero"], nights: 7, days: 8, price: 189000, priceNote: "indicative, per person", category: "Luxury", popularity: 84, departures: ["mumbai", "delhi", "bengaluru", "hyderabad", "chennai"],
    summary: "Lucerne, Interlaken and Zermatt by panoramic train, with Jungfraujoch and Mt Titlis.", highlights: ["Swiss Travel Pass", "Jungfraujoch", "Mt Titlis", "Glacier Express views"],
    itinerary: [{ title: "Zurich to Lucerne", text: "Lakeside old town." }, { title: "Mt Titlis", text: "Rotair cable car." }, { title: "Interlaken", text: "Scenic train." }, { title: "Jungfraujoch", text: "Top of Europe." }, { title: "Zermatt", text: "Matterhorn views." }, { title: "Gornergrat", text: "Cogwheel railway." }, { title: "Geneva", text: "Lake Geneva." }, { title: "Departure", text: "Fly home." }],
    inclusions: ["Hotels", "Breakfast", "Swiss Travel Pass"], exclusions: ["Airfare", "Schengen visa"], info: ["Sample package — final itinerary shared on enquiry"] },
  { slug: "thailand-island-hopper", title: "Thailand Island Hopper", destination: "thailand", image: "thailand", gallery: ["thailand", "andaman", "group"], nights: 5, days: 6, price: 38900, priceNote: "indicative, per person", category: "Adventure", popularity: 87, departures: ["mumbai", "delhi", "bengaluru", "kolkata", "chennai", "guwahati", "jaipur"],
    summary: "Phuket, Phi Phi and Krabi — longtail boats, beaches and Bangkok-free island time.", highlights: ["Phi Phi speedboat", "James Bond Island", "Krabi four islands", "Night markets"],
    itinerary: [{ title: "Phuket", text: "Arrive and relax." }, { title: "Phi Phi", text: "Speedboat island tour." }, { title: "Phang Nga", text: "James Bond Island." }, { title: "Krabi", text: "Transfer to Krabi." }, { title: "Four islands", text: "Longtail hopping." }, { title: "Departure", text: "Airport transfer." }],
    inclusions: ["Hotels", "Breakfast", "Tours as listed"], exclusions: ["Airfare", "National park fees"], info: ["Sample package — final itinerary shared on enquiry"] },
  { slug: "andaman-blue-escape", title: "Andaman Blue Escape", destination: "andaman", image: "andaman", gallery: ["andaman", "maldives", "kerala"], nights: 5, days: 6, price: 29900, priceNote: "indicative, per person", category: "Family", popularity: 85, departures: ["mumbai", "chennai", "kolkata", "delhi", "bengaluru", "hyderabad", "guwahati"],
    summary: "Port Blair, Havelock and Neil Island — Radhanagar beach, coral reefs and Cellular Jail.", highlights: ["Radhanagar beach", "Cellular Jail light show", "Ferry to Havelock", "Snorkelling"],
    itinerary: [{ title: "Port Blair", text: "Cellular Jail and light show." }, { title: "Havelock", text: "Ferry and Radhanagar sunset." }, { title: "Elephant beach", text: "Snorkelling." }, { title: "Neil Island", text: "Natural bridge." }, { title: "Port Blair", text: "Return ferry." }, { title: "Departure", text: "Airport transfer." }],
    inclusions: ["Hotels", "Breakfast", "Ferries", "Transfers"], exclusions: ["Airfare", "Water sports"], info: ["Sample package — final itinerary shared on enquiry"] },
];

/**
 * Departure cities shown in the "Start your journey closer to home" section on the home page.
 * `slug` is what each package lists in its `departures` array, so journey counts, nights and
 * "starts from" prices on the home page always come from real packages — edit the packages,
 * not this list, to change the numbers.
 *
 * `image` points at the pastel landmark artwork registered in `src/lib/images.ts` (200×150, 4:3)
 * and is used as the card thumbnail. `hue` (an oklch hue angle) is only the fallback tint if a
 * city is added before its artwork exists — the tile then draws a generated flight-path instead.
 */
export type DepartureCity = {
  slug: string; name: string; code: string; landmark: string; hue: number; image?: ImgKey;
};

export const departureCities: DepartureCity[] = [
  { slug: "mumbai", name: "Mumbai", code: "BOM", landmark: "Gateway of India", hue: 40, image: "mumbai" },
  { slug: "delhi", name: "Delhi NCR", code: "DEL", landmark: "India Gate", hue: 22, image: "delhi" },
  { slug: "bengaluru", name: "Bengaluru", code: "BLR", landmark: "Vidhana Soudha", hue: 148, image: "bengaluru" },
  { slug: "chennai", name: "Chennai", code: "MAA", landmark: "Marina Beach", hue: 200, image: "chennai" },
  { slug: "hyderabad", name: "Hyderabad", code: "HYD", landmark: "Charminar", hue: 288, image: "hyderabad" },
  { slug: "kolkata", name: "Kolkata", code: "CCU", landmark: "Howrah Bridge", hue: 232, image: "kolkata" },
  { slug: "pune", name: "Pune", code: "PNQ", landmark: "Shaniwar Wada", hue: 330, image: "pune" },
  { slug: "jaipur", name: "Jaipur", code: "JAI", landmark: "Hawa Mahal", hue: 12, image: "jaipur" },
  { slug: "ahmedabad", name: "Ahmedabad", code: "AMD", landmark: "Sabarmati Ashram", hue: 62, image: "ahmedabad" },
  { slug: "kochi", name: "Kochi", code: "COK", landmark: "Fort Kochi", hue: 172, image: "kochi" },
  { slug: "guwahati", name: "Guwahati", code: "GAU", landmark: "Kamakhya Temple", hue: 118, image: "guwahati" },
];

export const getCity = (slug: string) => departureCities.find((c) => c.slug === slug);
export const cityPackages = (slug: string) => packages.filter((p) => p.departures?.includes(slug));

export const experiences: { key: Category; title: string; line: string; image: ImgKey }[] = [
  { key: "Honeymoon", title: "Honeymoon Escapes", line: "For two, and the start of everything.", image: "honeymoon" },
  { key: "Family", title: "Family Holidays", line: "Room for every age, pace and appetite.", image: "kerala" },
  { key: "Adventure", title: "Adventure Trips", line: "Higher, further, a little wilder.", image: "adventure" },
  { key: "Luxury", title: "Luxury Getaways", line: "Quiet indulgence, perfectly arranged.", image: "maldives" },
  { key: "Group", title: "Group Departures", line: "Fixed dates, a tour leader, new friends.", image: "group" },
  { key: "Corporate", title: "Corporate Travel", line: "Offsites and incentives handled end to end.", image: "switzerland" },
];

// Edit this list to change the offers on the home page.
export const offers = [
  { title: "Winter Desert Departure", text: "Dubai with Abu Dhabi group tour from Mumbai · 15 Feb 2027", slug: "dubai-abu-dhabi-group-tour", tag: "Group departure" },
  { title: "New Year in Kerala", text: "29 Dec 2026 – 03 Jan 2027 · houseboat night included", slug: "kerala-gods-own-country", tag: "Festive season" },
  { title: "Weekend Darshan", text: "Jaipur with Khatu Shyam Ji · 3N/4D from ₹17,000", slug: "jaipur-khatu-shyam-ji", tag: "Spiritual" },
];

export const fmt = (n: number) => "₹" + n.toLocaleString("en-IN");
export const getPkg = (slug: string) => packages.find((p) => p.slug === slug);
export const getDest = (slug: string) => destinations.find((d) => d.slug === slug);
