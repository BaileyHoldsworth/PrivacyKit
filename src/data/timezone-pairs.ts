/**
 * Programmatic /time/<from>-to-<to>/ pages for the time-zone pairs people
 * search by abbreviation ("EST to PST", "AEST to GMT").
 *
 * Abbreviations are ambiguous and most of them name only half of a zone's
 * year (PST is winter-only; summer is PDT), so each one maps to a
 * representative IANA zone and every figure is computed from that zone's
 * real rules through Intl: at build time for the static HTML, and again in
 * the browser for the live clocks and converter. The helpers below are pure
 * and shared by both, so the static page and the live page cannot disagree.
 */

// ---------------------------------------------------------------- abbreviations

export interface TzAbbr {
  /** The abbreviation people search for, e.g. "PST". */
  code: string;
  /** Representative IANA zone this page follows. */
  zone: string;
  /** Name used in sentences: "Los Angeles", "India", "UTC". */
  place: string;
  /** "in Los Angeles"; empty for UTC/GMT, which are readings, not places. */
  where: string;
  /** For titles: "Pacific Time". */
  titleName: string;
  /** Abbreviation for the zone's standard (winter) time. */
  std: string;
  /** Abbreviation for its daylight-saving time, or null if it never changes. */
  dst: string | null;
  /** Year-independent description of the DST rule, if any. */
  dstRule?: string;
  /** Rough months the daylight-saving clock is in force: "March to November". */
  dstMonths?: string;
  /** UTC and GMT are references read on a 24-hour clock. */
  fixedRef?: boolean;
  /** What the abbreviation strictly means and what this page does with it (source side). */
  meaning: string;
  /** How converted results for this side are labelled (target side). */
  asTarget: string;
  /** Other things the same letters mean, or how they get misused. */
  ambiguity?: string;
  /** Who else shares this clock, and the exceptions nearby. */
  places: string;
}

const US_RULE = 'second Sunday in March to the first Sunday in November, switching at 2:00 am local time';
const EU_RULE = 'last Sunday in March to the last Sunday in October, switching at 01:00 UTC across the whole region at once';
const US_MONTHS = 'March to November';
const EU_MONTHS = 'March to October';

export const TZ_ABBRS: Record<string, TzAbbr> = {
  EST: {
    code: 'EST', zone: 'America/New_York', place: 'New York', where: 'in New York', titleName: 'Eastern Time',
    std: 'EST', dst: 'EDT', dstRule: US_RULE, dstMonths: US_MONTHS,
    meaning: 'Strictly, EST is Eastern Standard Time, UTC−5, the winter reading on the US East Coast. In everyday use people write EST (or the neutral ET) all year, including summer when the clocks actually show EDT, UTC−4, so this page follows the New York clock (America/New_York) through both.',
    asTarget: 'Converted New York times follow America/New_York: EST, UTC−5, from early November to mid-March and EDT, UTC−4, for the rest of the year. The converter labels whichever one applies on the date you enter.',
    places: 'Washington DC, Atlanta, Miami, Toronto and Montreal share the New York clock. Panama, Jamaica and the Mexican state of Quintana Roo (Cancún) sit on EST all year without daylight saving, so in summer they match Chicago rather than New York.',
  },
  CST: {
    code: 'CST', zone: 'America/Chicago', place: 'Chicago', where: 'in Chicago', titleName: 'Central Time',
    std: 'CST', dst: 'CDT', dstRule: US_RULE, dstMonths: US_MONTHS,
    meaning: 'CST is Central Standard Time, UTC−6, and its summer counterpart is CDT, UTC−5. The page uses America/Chicago, which moves between the two on the US dates, so a "CST" time in July is treated as CDT.',
    asTarget: 'Chicago results follow America/Chicago and switch between CST, UTC−6, and CDT, UTC−5, on the US dates, so a Central time in June always comes out labelled CDT.',
    ambiguity: 'Outside North America the same three letters mean China Standard Time (UTC+8, 14 hours ahead of Chicago in winter) or Cuba Standard Time (UTC−5), so check where a CST time came from before converting it.',
    places: 'Central time covers Chicago, Dallas, Houston, Minneapolis and Winnipeg. Saskatchewan keeps CST all year, and Mexico City has stayed on UTC−6 since Mexico dropped daylight saving in 2022, so both line up with Chicago only in winter.',
  },
  MST: {
    code: 'MST', zone: 'America/Denver', place: 'Denver', where: 'in Denver', titleName: 'Mountain Time',
    std: 'MST', dst: 'MDT', dstRule: US_RULE, dstMonths: US_MONTHS,
    meaning: 'MST is Mountain Standard Time, UTC−7. In summer most of the Mountain zone moves to MDT, UTC−6, and this page follows Denver (America/Denver) through both.',
    asTarget: 'Times for Denver come from America/Denver and read MST, UTC−7, through the winter and MDT, UTC−6, from March to November.',
    ambiguity: 'The catch is Arizona, which stays on MST all year (the Navajo Nation inside it is the exception and does change). Between March and November, Phoenix therefore shares a clock with Los Angeles rather than Denver; for an Arizona time, pick America/Phoenix in the full converter.',
    places: 'Denver, Salt Lake City, Albuquerque, Boise, Calgary and Edmonton follow the Denver clock and change on the same dates. Yukon, further north, has stayed on UTC−7 all year since 2020.',
  },
  PST: {
    code: 'PST', zone: 'America/Los_Angeles', place: 'Los Angeles', where: 'in Los Angeles', titleName: 'Pacific Time',
    std: 'PST', dst: 'PDT', dstRule: US_RULE, dstMonths: US_MONTHS,
    meaning: 'PST is Pacific Standard Time, UTC−8, in force from November to March; from March to November the West Coast runs PDT, UTC−7. Calendar invites and search boxes say PST (or PT) all year, so this page follows the Los Angeles clock (America/Los_Angeles) through both.',
    asTarget: 'Los Angeles results come from America/Los_Angeles: PST, UTC−8, through the winter and PDT, UTC−7, from March to November. A "PST" time in July is really PDT, and the converter labels it that way.',
    ambiguity: 'In the Philippines, PST also stands for Philippine Standard Time, UTC+8, a full 16 hours ahead of Los Angeles in winter.',
    places: 'California, Washington, Oregon and most of Nevada keep Pacific time. British Columbia moved its clocks forward in March 2026 for the last time and now stays on UTC−7, so through the winter Vancouver runs an hour ahead of Los Angeles.',
  },
  UTC: {
    code: 'UTC', zone: 'UTC', place: 'UTC', where: '', titleName: 'UTC',
    std: 'UTC', dst: null, fixedRef: true,
    meaning: 'UTC, Coordinated Universal Time, is the reference every offset on this page is measured from. It never changes for daylight saving, which is why servers, log files, flight plans and ISO 8601 timestamps ending in Z use it.',
    asTarget: 'The UTC side is printed on a 24-hour clock, the way logs and APIs write it, and it never shifts.',
    places: 'No country labels its everyday clock UTC, but Iceland, Ghana and Senegal sit at UTC+0 all year, so their clocks always read the same as UTC.',
  },
  GMT: {
    code: 'GMT', zone: 'Etc/GMT', place: 'GMT', where: '', titleName: 'GMT',
    std: 'GMT', dst: null, fixedRef: true,
    meaning: 'GMT here means the fixed reading UTC+0, which is how most converters and international schedules treat it. As a clock reading it is identical to UTC.',
    asTarget: 'GMT results sit at a fixed UTC+0 on a 24-hour clock; they do not follow the UK into BST.',
    ambiguity: 'Plenty of people say GMT when they mean UK time, and the two agree only in winter: from the last Sunday in March to the last Sunday in October, UK clocks show BST (UTC+1), an hour ahead of GMT.',
    places: 'Iceland, Ghana, Senegal and Ivory Coast keep GMT all year. The UK, Ireland and mainland Portugal use it only through the winter months.',
  },
  BST: {
    code: 'BST', zone: 'Europe/London', place: 'London', where: 'in London', titleName: 'UK Time',
    std: 'GMT', dst: 'BST', dstRule: EU_RULE, dstMonths: EU_MONTHS,
    meaning: 'BST is British Summer Time, UTC+1, which the UK uses from the last Sunday in March to the last Sunday in October. In winter the same clocks read GMT, UTC+0, so this page follows London (Europe/London) through both rather than pinning BST all year.',
    asTarget: 'London results follow Europe/London, which shows GMT from late October to late March and BST for the rest of the year, and every converted time carries whichever label is in force.',
    ambiguity: 'BST is also Bangladesh Standard Time, UTC+6, which is five hours ahead of the UK in summer.',
    places: 'One clock covers the whole UK. Ireland, mainland Portugal, the Canary Islands and the Faroe Islands read the same time and change at the same instant.',
  },
  CET: {
    code: 'CET', zone: 'Europe/Berlin', place: 'Berlin', where: 'in Berlin', titleName: 'Central European Time',
    std: 'CET', dst: 'CEST', dstRule: EU_RULE, dstMonths: EU_MONTHS,
    meaning: 'CET is Central European Time, UTC+1. From the last Sunday in March to the last Sunday in October the same countries run CEST, UTC+2, and this page follows Berlin (Europe/Berlin) across both.',
    asTarget: 'Results for Berlin come from Europe/Berlin and read CET, UTC+1, in winter and CEST, UTC+2, from late March to late October.',
    ambiguity: 'People often keep writing CET through the summer when they mean CEST, and that is exactly the hour this page corrects for.',
    places: 'More than 25 European countries share the clock, from Spain and France through Germany, Italy and Poland to Norway and Sweden. Spain keeps it despite lying mostly west of the Greenwich meridian, which is why sunsets in Madrid come so late.',
  },
  IST: {
    code: 'IST', zone: 'Asia/Kolkata', place: 'India', where: 'in India', titleName: 'India Time',
    std: 'IST', dst: null,
    meaning: 'IST here is India Standard Time, UTC+5:30: one zone for the whole country and no daylight saving. The half-hour offset is why conversions to IST land on the half hour instead of the hour.',
    asTarget: 'Results for India use Asia/Kolkata at UTC+5:30 on every date.',
    ambiguity: 'The same letters also mean Irish Standard Time (UTC+1, Ireland\'s summer clock) and Israel Standard Time (UTC+2), so an "IST" deadline from Dublin or Tel Aviv is a different moment entirely.',
    places: 'India has kept UTC+5:30 since 1945 and Sri Lanka uses the same offset. Nepal, next door, runs 15 minutes further ahead at UTC+5:45.',
  },
  AEST: {
    code: 'AEST', zone: 'Australia/Sydney', place: 'Sydney', where: 'in Sydney', titleName: 'Sydney Time',
    std: 'AEST', dst: 'AEDT', dstRule: 'first Sunday in October to the first Sunday in April, switching at 2:00 am standard time', dstMonths: 'October to April',
    meaning: 'AEST is Australian Eastern Standard Time, UTC+10. From the first Sunday in October to the first Sunday in April, New South Wales, Victoria, the ACT and Tasmania run AEDT, UTC+11, and this page follows Sydney (Australia/Sydney) through both.',
    asTarget: 'Sydney results follow Australia/Sydney: AEDT, UTC+11, from early October to early April and AEST, UTC+10, through the southern winter.',
    ambiguity: 'Queensland never switches, so Brisbane stays on AEST all year and sits an hour behind Sydney through the southern summer. For a Brisbane time, pick Australia/Brisbane in the full converter.',
    places: 'Sydney, Melbourne, Canberra and Hobart share the clock. Australia\'s summer falls in the northern winter, so against Europe or North America the gap swings by two hours across the year rather than one.',
  },
  AWST: {
    code: 'AWST', zone: 'Australia/Perth', place: 'Perth', where: 'in Perth', titleName: 'Perth Time',
    std: 'AWST', dst: null,
    meaning: 'AWST is Australian Western Standard Time, UTC+8, used across Western Australia with no daylight saving.',
    asTarget: 'Perth results use Australia/Perth at UTC+8 on every date.',
    ambiguity: 'Western Australia trialled daylight saving from 2006 to 2009 and voted it down at a referendum, so older schedules from those summers may quote an AWDT that no longer exists.',
    places: 'Perth shares its offset with Singapore, Hong Kong, Beijing and Manila, which often gives a Perth office more working overlap with Asia than with Sydney.',
  },
  JST: {
    code: 'JST', zone: 'Asia/Tokyo', place: 'Tokyo', where: 'in Tokyo', titleName: 'Japan Time',
    std: 'JST', dst: null,
    meaning: 'JST is Japan Standard Time, UTC+9, one zone for the whole country. Japan last changed its clocks for summer in 1951.',
    asTarget: 'Tokyo results use Asia/Tokyo at UTC+9 on every date.',
    places: 'South Korea sits on the same UTC+9 offset (as KST), so every Tokyo figure on this page holds for Seoul too.',
  },
  SGT: {
    code: 'SGT', zone: 'Asia/Singapore', place: 'Singapore', where: 'in Singapore', titleName: 'Singapore Time',
    std: 'SGT', dst: null,
    meaning: 'SGT is Singapore Time, UTC+8, with no daylight saving. Singapore moved from UTC+7:30 to UTC+8 on 1 January 1982, at the same moment as Peninsular Malaysia.',
    asTarget: 'Singapore results use Asia/Singapore at UTC+8 on every date.',
    places: 'Kuala Lumpur, Perth, Hong Kong, Beijing and Manila all read the same time as Singapore.',
  },
  HKT: {
    code: 'HKT', zone: 'Asia/Hong_Kong', place: 'Hong Kong', where: 'in Hong Kong', titleName: 'Hong Kong Time',
    std: 'HKT', dst: null,
    meaning: 'HKT is Hong Kong Time, UTC+8. Hong Kong last observed summer time in 1979.',
    asTarget: 'Hong Kong results use Asia/Hong_Kong at UTC+8 on every date.',
    places: 'It matches China Standard Time in Beijing and Shanghai, as well as Singapore, Taipei and Perth.',
  },
  NZST: {
    code: 'NZST', zone: 'Pacific/Auckland', place: 'Auckland', where: 'in Auckland', titleName: 'New Zealand Time',
    std: 'NZST', dst: 'NZDT', dstRule: 'last Sunday in September to the first Sunday in April, switching at 2:00 am standard time', dstMonths: 'September to April',
    meaning: 'NZST is New Zealand Standard Time, UTC+12. From the last Sunday in September to the first Sunday in April the country runs NZDT, UTC+13, and this page follows Auckland (Pacific/Auckland) through both.',
    asTarget: 'Auckland results follow Pacific/Auckland: NZDT, UTC+13, from late September to early April and NZST, UTC+12, the rest of the year.',
    places: 'Wellington and Christchurch share the Auckland clock. The Chatham Islands keep their own time 45 minutes ahead of the mainland, one of the few quarter-hour offsets in use.',
  },
  PHT: {
    code: 'PHT', zone: 'Asia/Manila', place: 'Manila', where: 'in Manila', titleName: 'Philippine Time',
    std: 'PHT', dst: null,
    meaning: 'PHT is Philippine Time, UTC+8, with no daylight saving; the Philippines last changed its clocks in 1990.',
    asTarget: 'Manila results use Asia/Manila at UTC+8 on every date.',
    ambiguity: 'Officially it is Philippine Standard Time, abbreviated PST or PhST, which collides with Pacific Standard Time. A "9:00 am PST" note from a Manila team could mean either, 16 hours apart in winter.',
    places: 'The whole archipelago shares one clock, and it matches Singapore, Hong Kong and Perth.',
  },
};

// ------------------------------------------------------------------------ pairs

export interface TzPair {
  slug: string;
  from: string;
  to: string;
  /** One unique, hand-checked worked example of who converts this pair. */
  note: string;
}

function buildPairs(list: [from: string, to: string, note: string][]): TzPair[] {
  return list.map(([from, to, note]) => ({ slug: `${from.toLowerCase()}-to-${to.toLowerCase()}`, from, to, note }));
}

// Built through one pure-annotated call so the browser bundle (which only
// needs the maths below) can drop the copy.
export const TIMEZONE_PAIRS: TzPair[] = /* @__PURE__ */ buildPairs([
  ['EST', 'PST', 'TV schedules and product launches are usually announced in Eastern time first. A 9:00 pm ET season premiere streams at 6:00 pm in Los Angeles, while an 8:00 am Eastern stand-up asks West Coast staff to log on at 5:00 am.'],
  ['PST', 'EST', 'Silicon Valley companies tend to quote keynotes and release times in Pacific time. A 10:00 am PT announcement reaches New York at 1:00 pm, and a 5:00 pm Pacific deadline is already 8:00 pm on the East Coast.'],
  ['EST', 'CST', 'With only an hour between them, the trap is the label rather than the arithmetic: a 2:00 pm CT webinar starts at 3:00 pm for anyone in New York, Atlanta or Miami.'],
  ['CST', 'EST', 'Plenty of US companies based in Texas or Illinois run their calendars on Central time. Add one hour for the East Coast: a 4:30 pm CT cut-off is 5:30 pm ET, past the end of many East Coast working days.'],
  ['CST', 'PST', 'Two hours separate Chicago and Los Angeles. A noon CT lunch session starts at 10:00 am on the West Coast, which is about the earliest slot that suits both offices.'],
  ['MST', 'EST', 'Denver runs two hours behind New York all year. Arizona is the exception worth remembering: in summer Phoenix is three hours behind New York, because it skips daylight saving.'],
  ['PST', 'MST', 'One hour separates Los Angeles and Denver in every season, since both change on the same US dates. In summer, Arizona\'s MST reads the same as Los Angeles, the usual source of a missed meeting.'],
  ['UTC', 'EST', 'Server logs, CI pipelines and status pages usually stamp times in UTC. Subtract five hours for New York in winter and four in summer: a 14:00 UTC deploy lands at 9:00 am EST in January but 10:00 am EDT in July.'],
  ['EST', 'UTC', 'Converting a New York time into UTC is the usual first step before writing a cron entry or booking a webinar platform that only accepts UTC. 6:00 pm EST is 23:00 UTC, while 6:00 pm EDT is 22:00 UTC.'],
  ['GMT', 'EST', 'Football kick-offs and forex trading sessions are often quoted in GMT. Read as the fixed UTC+0 reading, a 15:00 GMT kick-off is 10:00 am in New York in winter and 11:00 am in summer.'],
  ['EST', 'GMT', 'For an East Coast team working with Accra, Reykjavik or a GMT-based contract, 9:00 am EST is 14:00 GMT. The five-hour gap becomes four in summer, when New York moves to EDT and GMT itself stays put.'],
  ['UTC', 'PST', 'Cloud status pages and maintenance notices often quote UTC. For the West Coast, subtract eight hours in winter and seven in summer: a 03:00 UTC maintenance window falls at 7:00 pm PST the evening before.'],
  ['PST', 'GMT', 'A 9:00 am call in Los Angeles is 17:00 GMT in winter and 16:00 GMT in summer, which puts it near the end of a GMT-based working day either way.'],
  ['UTC', 'CST', 'Weather services and aviation forecasts publish times in UTC, often written Z for Zulu. Chicago is six hours behind UTC in winter and five in summer, so an 1800Z update is noon CST or 1:00 pm CDT.'],
  ['BST', 'EST', 'London and New York are five hours apart for most of the year, but the gap drops to four for a few weeks each spring and autumn because the US changes its clocks on different dates from the UK. Those weeks are when recurring transatlantic meetings drift.'],
  ['CET', 'EST', 'Berlin and New York sit six hours apart most of the year, which leaves a short shared window: 3:00 pm in Berlin is 9:00 am in New York. For about three weeks in March and one week around the start of November the gap shrinks to five hours.'],
  ['EST', 'CET', 'East Coast teams with European colleagues often have only the New York morning to work with: 8:00 am in New York is 2:00 pm in Paris or Berlin, and by noon in New York most Central European offices are winding down.'],
  ['EST', 'IST', 'New York to India is one of the busiest outsourcing corridors. In winter India is 10 hours 30 minutes ahead, so 6:30 pm IST, the end of an Indian working day, is 8:00 am EST; with New York on EDT the gap is 9 hours 30 minutes.'],
  ['IST', 'EST', 'Teams in Bengaluru, Pune or Hyderabad handing work to New York often schedule a call at the end of the Indian day. 7:30 pm IST is 9:00 am EST in winter and 10:00 am EDT in summer.'],
  ['PST', 'IST', 'California and India sit on nearly opposite sides of the clock: 9:00 am in Los Angeles is 10:30 pm IST in winter and 9:30 pm in summer. Teams usually alternate early-morning and late-evening calls.'],
  ['IST', 'PST', 'An Indian morning is the previous evening on the West Coast: 9:00 am IST is 7:30 pm PST the day before in winter, or 8:30 pm PDT in summer, which makes the Indian start of day the natural hand-over point.'],
  ['CST', 'IST', 'Chicago and India are 11 hours 30 minutes apart in winter and 10 hours 30 minutes in summer. An 8:00 am CST call reaches India at 7:30 pm, inside the Indian evening rather than the working day.'],
  ['GMT', 'IST', 'With neither side using daylight saving, GMT and IST are a fixed 5 hours 30 minutes apart, so 12:00 GMT is always 5:30 pm IST. The UK is the complication: in summer British clocks run BST, only 4 hours 30 minutes behind India.'],
  ['UTC', 'IST', 'Developers in India reading UTC timestamps in logs or API responses add 5 hours 30 minutes, every day of the year. A 23:45 UTC timestamp is already 5:15 am the next day in IST.'],
  ['CET', 'IST', 'Europe and India share a comfortable overlap: a 10:00 am CET meeting is 2:30 pm in India. When Europe moves to CEST the gap narrows from 4 hours 30 minutes to 3 hours 30 minutes.'],
  ['AEST', 'IST', 'Australian firms with Indian delivery centres work across 4 hours 30 minutes in the southern winter and 5 hours 30 minutes in summer. 2:00 pm in Sydney is 9:30 am in India in July, or 8:30 am in January.'],
  ['AEST', 'PST', 'Sydney is already into tomorrow when Los Angeles is at work: 9:00 am Tuesday in Sydney is between 2:00 pm and 4:00 pm Monday in California, depending on the date. Because the two cities change clocks in opposite seasons, the gap takes three different values in one year.'],
  ['PST', 'AEST', 'West Coast teams talking to Australia usually meet late in the Californian afternoon, which is the next morning in Sydney. In December, 4:00 pm PST is 11:00 am the following day in Sydney.'],
  ['AEST', 'EST', 'New York and Sydney are 14 to 16 hours apart, so a New York evening is the following morning in Sydney. An 8:00 am meeting in Sydney in July is 6:00 pm the previous day in New York.'],
  ['EST', 'AEST', 'A 5:00 pm EST finish in New York is 9:00 am the next day in Sydney during the Australian summer, so an end-of-day email from Manhattan arrives just as Sydney opens its inbox.'],
  ['AEST', 'GMT', 'Australian businesses quoting deadlines to international partners often convert to GMT. Sydney is 10 hours ahead of GMT in winter and 11 in summer, so 5:00 pm AEST is 07:00 GMT and 5:00 pm AEDT is 06:00 GMT.'],
  ['AEST', 'UTC', 'Australian developers convert to UTC when setting up cron jobs, cloud alerts or database timestamps. Midnight in Sydney is 14:00 UTC the day before in winter and 13:00 UTC in summer, so a daily job pinned to UTC drifts by an hour of Sydney time twice a year.'],
  ['AWST', 'AEST', 'Perth and Sydney are two hours apart from April to October and three from October to April, because only the eastern states use daylight saving. A 9:00 am start in Sydney in summer is 6:00 am in Perth.'],
  ['NZST', 'AEST', 'Auckland is usually two hours ahead of Sydney, but New Zealand starts daylight saving exactly one week before New South Wales, so for that week each spring the gap is three hours. Trans-Tasman meetings booked for that week are the ones that catch people out.'],
  ['JST', 'EST', 'Tokyo is 14 hours ahead of New York in winter and 13 in summer, and since Japan never changes its clocks the swing comes entirely from the US side. 9:00 am in Tokyo is 7:00 pm the previous evening in New York in winter.'],
  ['JST', 'PST', 'Teams in Tokyo and California work across a 17-hour gap in winter and 16 hours in summer. 10:00 am Tuesday in Tokyo is 5:00 pm Monday in Los Angeles on PST, or 6:00 pm Monday on PDT.'],
  ['SGT', 'IST', 'Regional teams split between Singapore and India work across a fixed 2 hours 30 minutes: a 9:00 am start in Singapore is 6:30 am in Bengaluru, and a 9:30 am stand-up in India lands at noon in Singapore.'],
  ['HKT', 'GMT', 'Hong Kong and London sit at either end of a long trading day, and the gap is easiest to state in GMT: 4:00 pm HKT, around the time the Hong Kong stock market closes, is 08:00 GMT. Through the UK summer that same moment reads 9:00 am on London clocks, because the UK runs BST.'],
  ['PHT', 'EST', 'The Philippines is a major base for customer support covering US East Coast hours, which means overnight shifts in Manila. A 9:00 am EST shift start is 10:00 pm in Manila; on EDT it is 9:00 pm.'],
  ['PHT', 'PST', 'Manila support teams covering the US West Coast start deep into the night: 8:00 am PST is midnight in Manila, and 8:00 am PDT is 11:00 pm. Both places say "PST" for their own time, so write the city as well as the code.'],
  ['CET', 'GMT', 'Central Europe runs one hour ahead of GMT in winter and two in summer. Converting a Paris or Berlin time into the fixed GMT reading, 14:00 CET is 13:00 GMT, while 14:00 CEST is 12:00 GMT.'],
  ['PST', 'CST', 'Two hours separate the West Coast from Chicago, Dallas and Houston all year, since both change clocks on the same US dates. A 9:00 am PT product demo starts at 11:00 am CT, and a Texas client\'s 4:00 pm CT deadline is 2:00 pm in Los Angeles.'],
  ['MST', 'PST', 'Denver sits one hour ahead of Los Angeles all year, so teams in Colorado, Utah and Idaho simply subtract an hour for California: a 10:00 am MT stand-up is 9:00 am PT. Arizona breaks the pattern in summer, when Phoenix and Los Angeles show the same time.'],
  ['EST', 'MST', 'New York is two hours ahead of Denver in every season. A 1:00 pm ET earnings call reaches Denver at 11:00 am MT, and an East Coast 9:00 am start means 7:00 am in the Rockies, early but workable for a quick check-in.'],
  ['CST', 'MST', 'Chicago runs one hour ahead of Denver all year. A 3:00 pm CT kick-off in Dallas is 2:00 pm MT in Denver or Salt Lake City. Phoenix matches Denver in winter but falls two hours behind Chicago in summer, because Arizona keeps MST all year.'],
  ['GMT', 'PST', 'Times quoted in GMT for aviation briefings or global releases land eight hours earlier in Los Angeles in winter and seven in summer, because GMT itself never changes. A 17:00 GMT release reaches California at 9:00 am PST in January and 10:00 am PDT in July.'],
  ['UTC', 'CET', 'European business hours start one hour after UTC in winter and two hours after in summer. A 08:00 UTC maintenance window opens at 9:00 am in Berlin, Paris or Madrid in January, but at 10:00 am CEST between late March and late October.'],
  ['UTC', 'AEST', 'Sydney is ten hours ahead of UTC in the southern winter and eleven in the southern summer, when New South Wales switches to AEDT. A 22:00 UTC deployment lands at 8:00 am the next morning in Sydney in July, but at 9:00 am in January.'],
  ['IST', 'GMT', 'India is five and a half hours ahead of GMT all year, since neither changes its clocks. A 2:30 pm IST call with a London office reads as 09:00 GMT, although in the UK summer London\'s own clocks show 10:00 BST for that same moment.'],
  ['IST', 'UTC', 'Converting Indian time to UTC means subtracting five hours thirty minutes, with no daylight saving on either side to complicate it. Midnight IST is 18:30 UTC on the previous day, which is why batch jobs scheduled in UTC for Indian payroll often appear to run the day before.'],
  ['IST', 'CET', 'The gap between India and central Europe is four and a half hours in the northern winter and three and a half in summer, when Berlin and Paris move to CEST. A 6:00 pm IST end-of-day hand-over reaches Frankfurt at 1:30 pm in January and 2:30 pm in July.'],
  ['IST', 'AEST', 'Sydney is four and a half hours ahead of India from April to early October and five and a half while New South Wales is on daylight saving. A 10:00 am IST support shift begins at 2:30 pm in Sydney in July but 3:30 pm in December.'],
  ['GMT', 'AEST', 'Anything quoted strictly in GMT, such as an aviation schedule or a contract deadline, lands ten or eleven hours later on Sydney\'s clock. 15:00 GMT is 1:00 am the next day in Sydney in July and 2:00 am in January, when New South Wales is on AEDT.'],
  ['EST', 'JST', 'Tokyo is fourteen hours ahead of New York in winter and thirteen in summer, so the two working days barely overlap. A 7:00 pm EST call in January is 9:00 am the next morning in Tokyo; in July the same 9:00 am JST slot means joining at 8:00 pm EDT.'],
  ['PST', 'JST', 'Japan is sixteen or seventeen hours ahead of California, so Tokyo\'s morning is the previous evening on the West Coast. A 5:00 pm PST meeting in January opens at 10:00 am JST the following day; in summer, 10:00 am in Tokyo is 6:00 pm PDT.'],
  ['BST', 'PST', 'London and Los Angeles are eight hours apart for most of the year, because both shift by an hour in spring and autumn. For a few weeks in March and about a week around the start of November only one side has changed, and the gap is seven hours. A 4:00 pm UK webinar is usually 8:00 am in California.'],
  ['PST', 'BST', 'A 9:00 am PT start in San Francisco is 5:00 pm in London, so West Coast teams with UK colleagues share only the very start of their day. Either side of the clock changes the gap is briefly seven hours, because the US and the UK switch on different Sundays.'],
  ['EST', 'BST', 'New York is five hours behind London for most of the year: a 9:00 am ET meeting is 2:00 pm in London, and a 5:00 pm UK close is noon on the East Coast. For two or three weeks in March and about a week around early November the gap drops to four hours.'],
  ['BST', 'IST', 'India is four and a half hours ahead of the UK in summer and five and a half in winter, because only the UK changes its clocks. A 10:00 am London stand-up is 2:30 pm in Bengaluru from late March to late October, and 3:30 pm for the rest of the year.'],
  ['GMT', 'CST', 'Chicago is six hours behind GMT in winter and five in summer, when it moves to CDT while GMT stays fixed. A 14:00 GMT deadline in a UK contract falls at 8:00 am in Chicago in January and 9:00 am in July.'],
  ['CST', 'GMT', 'Chicago\'s futures markets and data feeds stamped in GMT meet constantly. Add six hours in winter and five in summer: an 8:30 am CT market open corresponds to 14:30 GMT in January and 13:30 GMT in July.'],
  ['CET', 'PST', 'Berlin, Paris and Amsterdam are nine hours ahead of Los Angeles for most of the year. A 6:00 pm CET call is 9:00 am in California, about the only slot where both offices are at work. In the weeks when only one side has changed its clocks, the gap is eight hours.'],
  ['PST', 'CET', 'European partners waking up to a West Coast evening message is routine: 11:00 pm PT is already 8:00 am in central Europe. Meetings from 8:00 to 9:00 am PT land at 5:00 to 6:00 pm in Berlin or Madrid, the last workable hour there.'],
  ['AEST', 'BST', 'Sydney and London are nine hours apart in the northern summer and eleven in the northern winter, with a ten-hour gap for a few weeks in between, because the hemispheres change clocks in opposite seasons. A 7:00 pm Sydney call reaches London at 10:00 am in July and 8:00 am in January.'],
  ['HKT', 'EST', 'Hong Kong is thirteen hours ahead of New York in winter and twelve in summer. The Hong Kong stock exchange\'s 9:30 am open is 8:30 pm EST the previous evening in January, and 9:30 pm EDT in July.'],
]);

// ------------------------------------------------- wall clock <-> epoch (Intl)

export interface WallParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const partsFmtCache = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(zone: string): Intl.DateTimeFormat {
  let fmt = partsFmtCache.get(zone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    partsFmtCache.set(zone, fmt);
  }
  return fmt;
}

/** The wall-clock reading an instant produces in a zone. */
export function wallParts(epochMs: number, zone: string): WallParts {
  const parts: Record<string, number> = {};
  for (const p of partsFormatter(zone).formatToParts(epochMs)) {
    if (p.type !== 'literal') parts[p.type] = parseInt(p.value, 10);
  }
  return {
    year: parts.year ?? 1970,
    month: parts.month ?? 1,
    day: parts.day ?? 1,
    hour: (parts.hour ?? 0) % 24,
    minute: parts.minute ?? 0,
    second: parts.second ?? 0,
  };
}

/** Wall-clock parts read as if they were UTC (setUTCFullYear avoids the 2-digit-year trap). */
export function partsToUTC(p: WallParts): number {
  const d = new Date(Date.UTC(2000, p.month - 1, p.day, p.hour, p.minute, p.second));
  d.setUTCFullYear(p.year);
  return d.getTime();
}

/** UTC offset of a zone at an instant, in whole minutes (east positive). */
export function offsetMinutes(zone: string, epochMs: number): number {
  const t = Math.floor(epochMs / 1000) * 1000;
  return Math.round((partsToUTC(wallParts(t, zone)) - t) / 60_000);
}

/**
 * The instant whose wall clock in `zone` reads `wallUTC` (the wall time
 * encoded with Date.UTC). Same refinement as the Timezone Converter tool:
 * times skipped by a spring-forward land past the gap, and times repeated by
 * a fall-back take the first occurrence.
 */
export function wallToEpoch(wallUTC: number, zone: string): number {
  // The zone's offsets a day either side bracket any transition near this
  // wall time. Each offset gives one candidate instant; a candidate is real
  // when the zone actually uses that offset at that instant.
  const before = offsetMinutes(zone, wallUTC - 86_400_000);
  const after = offsetMinutes(zone, wallUTC + 86_400_000);
  const valid = [...new Set([before, after])]
    .map((o) => wallUTC - o * 60_000)
    .filter((e) => wallUTC - offsetMinutes(zone, e) * 60_000 === e)
    .sort((a, b) => a - b);
  // Two valid instants: the wall time repeats (fall-back), take the first.
  // None: it falls in a spring-forward gap; reading it with the pre-change
  // offset lands the same distance past the gap.
  return valid[0] ?? wallUTC - before * 60_000;
}

// ------------------------------------------------------------------ formatting

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const pad = (n: number, w = 2): string => String(n).padStart(w, '0');

/** "UTC+10", "UTC−8", "UTC+5:30", "UTC+0". Uses a real minus sign. */
export function fmtOffset(min: number): string {
  const sign = min < 0 ? '−' : '+';
  const abs = Math.abs(min);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `UTC${sign}${h}${m ? `:${pad(m)}` : ''}`;
}

/** Minutes of the day as "9:00 am" (or "09:00" on a 24-hour clock). */
export function fmtClock(minOfDay: number, clock24 = false): string {
  const m = ((minOfDay % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = pad(m % 60);
  if (clock24) return `${pad(h)}:${mm}`;
  return `${((h + 11) % 12) + 1}:${mm} ${h < 12 ? 'am' : 'pm'}`;
}

/** "3 hours", "9 hours 30 minutes", "1 hour", "45 minutes". Sign ignored. */
export function fmtGapLong(min: number): string {
  const abs = Math.abs(min);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const parts: string[] = [];
  if (h || !m) parts.push(`${h} hour${h === 1 ? '' : 's'}`);
  if (m) parts.push(`${m} minutes`);
  return parts.join(' ');
}

/** "3 h", "10 h 30 m". Sign ignored. */
export function fmtGapShort(min: number): string {
  const abs = Math.abs(min);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return m ? `${h} h ${m} m` : `${h} h`;
}

/** "9.5" style hours for compact ranges. Sign ignored. */
export function fmtHoursDecimal(min: number): string {
  return String(Math.round((Math.abs(min) / 60) * 100) / 100);
}

/** "Thu 17 Dec" for a wall date. */
export function fmtDayDate(p: Pick<WallParts, 'year' | 'month' | 'day'>): string {
  const d = new Date(Date.UTC(2000, p.month - 1, p.day));
  d.setUTCFullYear(p.year);
  return `${WEEKDAYS[d.getUTCDay()]} ${p.day} ${MONTHS_SHORT[p.month - 1]}`;
}

/** "8 Mar" (short) or "8 March" (long). */
export function fmtDayMonth(p: Pick<WallParts, 'month' | 'day'>, long = false): string {
  return `${p.day} ${(long ? MONTHS_LONG : MONTHS_SHORT)[p.month - 1]}`;
}

/** The value a datetime-local input expects. */
export function toInputValue(p: WallParts): string {
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

// ----------------------------------------------------------- pair analysis

/** The slice of an abbreviation the browser needs (serialised into the page). */
export interface PairSide {
  code: string;
  zone: string;
  place: string;
  where: string;
  std: string;
  dst: string | null;
  /** Standard-time offset in minutes (the smaller of the January and July offsets). */
  stdOff: number;
  clock24: boolean;
  fixedRef: boolean;
}

export function sideOf(abbr: TzAbbr, year: number): PairSide {
  const jan = offsetMinutes(abbr.zone, Date.UTC(year, 0, 15));
  const jul = offsetMinutes(abbr.zone, Date.UTC(year, 6, 15));
  return {
    code: abbr.code,
    zone: abbr.zone,
    place: abbr.place,
    where: abbr.where,
    std: abbr.std,
    dst: abbr.dst,
    stdOff: Math.min(jan, jul),
    clock24: Boolean(abbr.fixedRef),
    fixedRef: Boolean(abbr.fixedRef),
  };
}

/** The abbreviation a side shows at a given offset ("PDT" at UTC−7). */
export function codeAt(side: PairSide, off: number): string {
  if (off === side.stdOff) return side.std;
  if (side.dst && off > side.stdOff) return side.dst;
  return fmtOffset(off);
}

interface Transition {
  at: number;
  before: number;
  after: number;
}

const DAY = 86_400_000;

/** Offset changes of a zone in [fromMs, toMs), found to the minute. */
export function zoneTransitions(zone: string, fromMs: number, toMs: number): Transition[] {
  const out: Transition[] = [];
  let prevT = fromMs;
  let prev = offsetMinutes(zone, fromMs);
  for (let t = fromMs + DAY; prevT < toMs; t += DAY) {
    const tt = Math.min(t, toMs);
    const off = offsetMinutes(zone, tt);
    if (off !== prev) {
      let lo = prevT;
      let hi = tt;
      while (hi - lo > 60_000) {
        const mid = lo + Math.floor((hi - lo) / 120_000) * 60_000;
        if (offsetMinutes(zone, mid) === prev) lo = mid;
        else hi = mid;
      }
      if (hi < toMs) out.push({ at: hi, before: prev, after: off });
      prev = off;
    }
    prevT = tt;
  }
  return out;
}

export interface Segment {
  start: number;
  end: number;
  offA: number;
  offB: number;
  /** Which side's clock change opened this segment. */
  changed: 'a' | 'b' | 'both' | null;
  /** Shorter than two days: the hours between two clocks changing on one night. */
  blip: boolean;
}

export interface TimelineRow {
  from: string;
  to: string;
  offA: number;
  offB: number;
  codeA: string;
  codeB: string;
  /** offB - offA, minutes. */
  gap: number;
  /** Length of the row in days (for picking the main column). */
  days: number;
}

export interface GapColumn {
  gap: number;
  days: number;
  combos: string[];
}

export interface YearSummary {
  year: number;
  segments: Segment[];
  rows: TimelineRow[];
  columns: GapColumn[];
  blips: string[];
  dates: string;
}

function segmentsFor(a: PairSide, b: PairSide, year: number): Segment[] {
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  const changes = new Map<number, 'a' | 'b' | 'both'>();
  for (const t of zoneTransitions(a.zone, start, end)) changes.set(t.at, 'a');
  for (const t of zoneTransitions(b.zone, start, end)) {
    changes.set(t.at, changes.get(t.at) === 'a' ? 'both' : 'b');
  }
  const bounds = [...changes.keys()].sort((x, y) => x - y);
  const edges = [start, ...bounds, end];
  const out: Segment[] = [];
  for (let i = 0; i < edges.length - 1; i++) {
    const s = edges[i]!;
    const e = edges[i + 1]!;
    out.push({
      start: s,
      end: e,
      offA: offsetMinutes(a.zone, s),
      offB: offsetMinutes(b.zone, s),
      changed: changes.get(s) ?? null,
      blip: e - s < 2 * DAY && i > 0 && i < edges.length - 2,
    });
  }
  return out;
}

function changeZone(seg: Segment, a: PairSide, b: PairSide): PairSide {
  return seg.changed === 'b' ? b : a;
}

function dayBefore(p: WallParts): WallParts {
  const d = new Date(Date.UTC(2000, p.month - 1, p.day - 1));
  d.setUTCFullYear(p.year);
  return { ...p, year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/**
 * Everything year-dependent about a pair: the periods with a constant gap,
 * the distinct gaps (table columns), the clock-change dates, and the short
 * windows on changeover nights when only one side has switched.
 */
export function yearSummary(a: PairSide, b: PairSide, year: number): YearSummary {
  const segments = segmentsFor(a, b, year);

  // Visible rows: drop changeover-night blips, merge neighbours with equal offsets.
  const merged: Segment[] = [];
  for (const seg of segments) {
    if (seg.blip) continue;
    const last = merged[merged.length - 1];
    if (last && last.offA === seg.offA && last.offB === seg.offB) last.end = seg.end;
    else merged.push({ ...seg });
  }
  const yearStart = Date.UTC(year, 0, 1);
  const yearEnd = Date.UTC(year + 1, 0, 1);
  const rows: TimelineRow[] = merged.map((seg, i) => {
    const startZone = changeZone(seg, a, b);
    const from = seg.start === yearStart ? '1 Jan' : fmtDayMonth(wallParts(seg.start, startZone.zone));
    const next = merged[i + 1];
    const to =
      !next || seg.end === yearEnd
        ? '31 Dec'
        : fmtDayMonth(dayBefore(wallParts(next.start, changeZone(next, a, b).zone)));
    return {
      from,
      to,
      offA: seg.offA,
      offB: seg.offB,
      codeA: codeAt(a, seg.offA),
      codeB: codeAt(b, seg.offB),
      gap: seg.offB - seg.offA,
      days: Math.round((seg.end - seg.start) / DAY),
    };
  });

  const byGap = new Map<number, GapColumn>();
  for (const r of rows) {
    const col = byGap.get(r.gap) ?? { gap: r.gap, days: 0, combos: [] };
    col.days += r.days;
    const named = [a.dst ? r.codeA : '', b.dst ? r.codeB : ''].filter(Boolean);
    const combo = named.length ? named.join(' and ') : `${r.codeA} and ${r.codeB}`;
    if (!col.combos.includes(combo)) col.combos.push(combo);
    byGap.set(r.gap, col);
  }
  const columns = [...byGap.values()].sort((x, y) => y.days - x.days || x.gap - y.gap);

  // Changeover nights: one clock has moved, the other has not yet.
  const blips: string[] = [];
  segments.forEach((seg, i) => {
    if (!seg.blip) return;
    const prev = segments[i - 1];
    const next = segments[i + 1];
    if (!prev || !next || seg.changed === 'both') return;
    const first = changeZone(seg, a, b);
    const second = seg.changed === 'a' ? b : a;
    const before = seg.changed === 'a' ? prev.offA : prev.offB;
    const localChange = fmtClock(Math.floor(((seg.start + before * 60_000) % DAY + DAY) % DAY / 60_000));
    const date = fmtDayMonth(wallParts(seg.start, first.zone), true);
    const dur = Math.round((seg.end - seg.start) / 60_000);
    const gapNow = seg.offB - seg.offA;
    const gapAfter = next.offB - next.offA;
    const usual = gapNow % 60 === 0 && gapAfter % 60 === 0 ? String(Math.abs(gapAfter) / 60) : fmtGapLong(gapAfter);
    blips.push(
      `On ${date}, ${first.place} changes its clocks at ${localChange} local time and ${second.place} follows ${fmtGapLong(dur)} later; in between, the gap is ${fmtGapLong(gapNow)} instead of ${usual}.`,
    );
  });

  return { year, segments, rows, columns, blips, dates: datesSentence(a, b, year) };
}

function changeList(side: PairSide, year: number): string {
  const ts = zoneTransitions(side.zone, Date.UTC(year, 0, 1), Date.UTC(year + 1, 0, 1));
  return ts
    .map((t) => `${t.after > t.before ? 'forward' : 'back'} on ${fmtDayMonth(wallParts(t.at, side.zone), true)}`)
    .join(' and ');
}

function staysSentence(side: PairSide): string {
  return side.fixedRef ? `${side.code} itself never changes.` : `${side.place} stays on ${side.std} all year.`;
}

/** "In 2026, New York and Los Angeles both move their clocks forward on 8 March and back on 1 November." */
export function datesSentence(a: PairSide, b: PairSide, year: number): string {
  const la = changeList(a, year);
  const lb = changeList(b, year);
  if (!la && !lb) return `Neither side changed its clocks in ${year}.`;
  if (la && la === lb) return `In ${year}, ${a.place} and ${b.place} both move their clocks ${la}.`;
  if (la && lb) return `In ${year}, ${a.place} moves its clocks ${la}, while ${b.place} moves ${lb}.`;
  const moving = la ? a : b;
  const still = la ? b : a;
  return `In ${year}, ${moving.place} moves its clocks ${la || lb}. ${staysSentence(still)}`;
}

/** Longest window inside [s1,e1] in A and [s2,e2] in B, as A-minutes, for a gap (B = A + gap). */
export function overlapWindow(
  gap: number,
  s1: number,
  e1: number,
  s2: number,
  e2: number,
): { start: number; end: number } | null {
  let best: { start: number; end: number } | null = null;
  for (const k of [-1440, 0, 1440]) {
    const start = Math.max(s1, s2 - gap + k);
    const end = Math.min(e1, e2 - gap + k);
    if (end - start > 0 && (!best || end - start > best.end - best.start)) best = { start, end };
  }
  return best;
}

/** "" or " the next day" / " the previous day" for a wall time shifted by `gap`. */
export function dayShiftPhrase(minA: number, gap: number): string {
  const t = minA + gap;
  if (t >= 1440) return ' the next day';
  if (t < 0) return ' the previous day';
  return '';
}

/** Plain-text description of one instant in both zones (static prefill and live result). */
export function describeInstant(epoch: number, a: PairSide, b: PairSide): string {
  const say = (side: PairSide): string => {
    const p = wallParts(epoch, side.zone);
    const code = codeAt(side, offsetMinutes(side.zone, epoch));
    const where = side.where ? ` ${side.where}` : '';
    return `${fmtClock(p.hour * 60 + p.minute, side.clock24)} ${code} on ${fmtDayDate(p)}${where}`;
  };
  return `${say(a)} is ${say(b)}.`;
}
