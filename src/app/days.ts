/** Days that move the whole market. Every list says where its dates come from, and they have to be renewed once a year. */
export interface Day { d: string; name: string; when: string; about: string; url: string }

/** NYSE holidays and early closes, https://www.nyse.com/markets/hours-calendars */
export const SHUT = new Set(["2026-12-25", "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24"]);
export const EARLY = new Set(["2026-12-24", "2027-11-26"]);

/** The second day of each meeting. The Federal Reserve moved its 2027 dates on November 12, 2026, and the one in October has no rate decision. */
const FED = ["2027-01-27", "2027-03-17", "2027-04-28", "2027-06-09", "2027-07-28", "2027-09-15", "2027-11-17"];
/** From the federal government's list of release dates for 2027. */
const JOBS = ["2027-01-08", "2027-02-05", "2027-03-05", "2027-04-02", "2027-05-07", "2027-06-04", "2027-07-02", "2027-08-06", "2027-09-03", "2027-10-08", "2027-11-05", "2027-12-03"];
const PRICES = ["2027-01-13", "2027-02-11", "2027-03-10", "2027-04-13", "2027-05-12", "2027-06-10", "2027-07-14", "2027-08-11", "2027-09-14", "2027-10-14", "2027-11-10", "2027-12-10"];

const all: Day[] = [
  ...FED.map((d) => ({ d, name: "Interest rate decision", when: "2 pm in New York", about: "The Federal Reserve says if borrowing gets cheaper or more expensive. Almost every price reacts to it.", url: "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm" })),
  ...PRICES.map((d) => ({ d, name: "Inflation report", when: "8:30 am in New York", about: "How much more people pay for the same things than a year ago. High inflation often means higher interest rates.", url: "https://www.bls.gov/schedule/news_release/cpi.htm" })),
  ...JOBS.map((d) => ({ d, name: "Jobs report", when: "8:30 am in New York", about: "How many jobs were added last month, and how many people are looking for one.", url: "https://www.bls.gov/schedule/news_release/empsit.htm" })),
  ...[...SHUT].map((d) => ({ d, name: "Markets closed", when: "All day", about: "A holiday. US stock exchanges don’t open.", url: "https://www.nyse.com/markets/hours-calendars" })),
  ...[...EARLY].map((d) => ({ d, name: "Early close", when: "1 pm in New York", about: "US stock exchanges close three hours early.", url: "https://www.nyse.com/markets/hours-calendars" })),
].sort((a, b) => (a.d < b.d ? -1 : 1));
export const daysOn = (d: string) => all.filter((x) => x.d === d);
export const daysFrom = (d: string, n = 5) => all.filter((x) => x.d >= d).slice(0, n);
