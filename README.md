# Outcrop

A fintech app study. Look up almost any US company, see where its money goes, and keep track of the shares you own.

**[Open it at stefantilke.com/lab/outcrop](https://stefantilke.com/lab/outcrop/)**

![Home, with a portfolio drawn as layers](docs/home.jpg)

I was curious how good of a finance app I could make with AI, and how far I could take it without spending a bunch of money. Live market data is expensive, but every public company in the US has to publish its numbers, and anyone can use those for free. So the app is about getting to know a company: what it earns, where that money goes and what you'd pay for a share.

It's a design study, so please don't trade with it.

## What's inside

- A page for each of about 5,700 companies, with the price drawn on layers of profit, and a picture of where every dollar of sales went.
- Explore, which shows about 3,700 companies at once as dots you can sort by growth, cost or who moved the most.
- A portfolio, watchlists, notes and alerts. You can save the reason you bought something, and the app checks it against the newest report.
- Markets, a calendar, official filings, side by side comparisons, and a screener that understands a normal sentence.
- A game with $10,000 of pretend money and prices from the past.
- Light and dark mode, phones, and a design system page at `#/system`.

![Explore, with companies as dots](docs/explore.jpg)

## Run it

```sh
npm install
npm run dev
```

It's TypeScript and Vite, with no framework and no server. The data is already in `public/data`, so it works right away. What you add stays in your browser.

`src/app/main.ts` is the frame around every page, `src/app/pages` has the pages, and `src/app/app.css` has the values of the design system. [DESIGN.md](DESIGN.md) explains the rules behind it.

## Where the data comes from

- **Company numbers and closing prices** come from the SEC, up to November 2026. Closing prices are published a few weeks late, so there's always a date next to them. Where a number is missing, the app shows a dash.
- **Live prices** are TradingView's free charts, which show their name and link. The app can't read what's in them.
- **News** is loaded in your browser from The New York Times' public feeds and from links on Hacker News. No stories are stored here. If you put your own copy online, check their terms first.
- **Company logos** aren't in this repo, because they belong to their companies. You'll see letters instead. `node scripts/fetch-logos.mjs` collects them from the companies' own websites.

To build the data again, run `npm run fetch` and then `npm run build-data`. The closing prices come from a file you download from the SEC by hand and save as `.cache/sec-closing-prices.txt.gz`.

## Credits

Fonts are Saira and Hanken Grotesk, both under the SIL Open Font License. Some logos are found with the help of Simple Icons and Wikidata.

Designed and directed by [Stefan Tilke](https://stefantilke.com), built with Claude Code.

## License

The code is under the [MIT License](LICENSE).
