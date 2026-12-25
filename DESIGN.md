# Design rules

Read this before touching the interface. The values live in `src/app/app.css`, and the app shows the same system at `#/system` (Help, "The app", at the bottom). That page reads colors, sizes and counts from the running app, but its sentences are typed, so change them together.

## The idea

An instrument for reading companies: two data colors on a deep warm-cool ground, dials and arcs, tiles you can count, solid shapes, large clear numbers. Left out: small capitals, thin lines around things, glow, codes and labels that mean nothing, 45 degree corners.

**One drawing per page may be special, and it has to say something a plain chart can't.** On Home and Portfolio it's the range of layers, on a company the years of profit under its price and the money drawing, on Explore the dots, on the Calendar the season, on Markets the map, on Beat the S&P 500 the year that unfolds, on the longer game the dial.

**The deep window.** That drawing sits in a deep petrol panel (`.window`) in both themes, so light mode has a rich place too. Screener, Filings and Compare have none, because tables read better on light panels. Its colors run from teal over cream to orange.

## Rules

1. **Every number can be traced.** It comes from a filing, or it says that it's an estimate.
2. **Color belongs to data.** Teal comes in, rises or holds. Orange falls or breaks. Cream (dark) and ochre (light) are what's kept. Buttons are ink, never a color.
2b. **No outlines and no divider lines.** Surfaces are told apart by color and space. Rows show themselves on hover.
2c. **Tiles count.** Bars and the dial are cut every round amount, and the amount is written below. That replaces the axis.
2d. **Layers are solid shapes.** Each one reaches the ground and covers the one behind it, so no gap or line shows between two. The curve goes through one averaged point every 7 pixels (`smooth` in `folio.ts`), and the number you read is the exact one of the day.
2e. **Logos have no ring and no ground of their own.** In light mode the ones drawn on white take the tone of the tile.
3. **Words first.** A sentence says what happened, and the chart shows it.
4. **Left is for going places, right is about you, the middle is about companies.**
5. **Pages open at once.** Only TradingView's boxes load, and their space is reserved.
6. **Motion shows what changed** and lasts one of four lengths: `--quick` 140 ms, `--fade` 200, `--slide` 300, `--panel-in` 400, with the soft easing `--pillow` (`--ease` for hover). Dots may take 1.1 seconds, so the eye can follow them. It stops for people who ask for less motion.
7. **Everything a mouse can do, a keyboard and a thumb can do too.** Arrow keys read every chart.
8. **Text says what a thing is.** Technical words are explained behind the small info mark.

## Color

| Use | Light | Dark |
|---|---|---|
| Behind panels, panels | `#e8ecea`, `#f8faf8` | `#0a1517`, `#122528` |
| Text: main, second, quiet | `#0f2a2e`, `#46595b`, `#586a6b` | `#f3ebdc`, `#b9bfb6`, `#8f9d99` |
| Buttons | `#0f2a2e` | `#f3ebdc` |
| Up and holds, down and broken | `#0a6f68`, `#b23a14` | `#56c9bb`, `#ff8a62` |
| A dollar of sales: profit, tax, administration, research, cost | `--l1` to `--l5`, the rest is `--l6` | own steps |
| Companies being compared | `--c1` to `--c5`, always in this order | own steps |

The colors for compared companies pass the test for color blindness in both themes (2026-12-24). In the money drawing the dark cream is lighter than that test wants, on purpose: it has to stand far from the orange next to it, and every stream has its name on it. Teal and orange also stay apart for people who can't tell green from red, which the old green and red didn't. Text has at least 4.5:1 contrast on every surface it's used on.

## Type

Saira for numbers and headlines (it has a width axis, large sizes are set a little wider), Hanken Grotesk for everything else, digits of equal width. Sentence case everywhere. There are seven styles and two weights of text (450 and 600). A new size needs a reason that none of these can serve.

| Token | Size | For |
|---|---|---|
| `--t-hero` | Saira 46 | The one number a page is about |
| `--t-h1` | Saira 25 | Page title |
| `--t-num` | Saira 20 | A number or name that leads its part |
| `--t-h2` | Saira 16 | Card title |
| `--t-body`, `--s-body` | Hanken 14 | Everything you read or press |
| `--s-small` | Hanken 13 | Notes next to something else, dates, axes |
| `--s-mini` | Hanken 11 | Inside a drawing |

On phones (up to 640 wide) `--s-body` is 15 and `--s-mini` 12. Two things are outside the scale: labels on dots and map tiles grow with their shape, and form fields on touch screens are 16 so the phone doesn't zoom in.

## Space and corners

Ten steps: 2, 4, 6, 8, 10, 12, 16, 22, 32, 44. Nothing in between. A panel has `--pad` (22, on phones 16) on all four sides, a small card 16, panels are 16 apart, a card title has 12 below it. A list at the bottom of a panel gives back the space of its last row, so the bottom looks like the top.

Five corner sizes, and nothing in between:

| Token | For |
|---|---|
| `--r-4` | Bars, tiles, keys |
| `--r-8` | Tags, tips, the choice inside a control |
| `--r-12` | Buttons, fields, controls, rows |
| `--r-16` | Menus and small cards |
| `--r-24` | Panels, dialogs, the deep window |

The outer corner is the inner one plus the space between them: 8 inside, 4 between, 12 outside. Knobs and the dots in legends are circles. Company logos keep 30% of their size.

## Nothing jumps

Pressing, loading or opening something may only change what it's about. Everything else stays where it is, in every single frame.

- A chart draws at once, in the same step that makes it. It never waits to be measured first (`fit()` before `ro.observe`).
- A chart that shows something else is told so (`set`). It isn't thrown away and built again.
- Text that changes with a choice has its lines reserved (`min-height`), and no text is set twice in a row.
- A button whose words change is as wide as its longest words. A button that comes later has its place from the start.
- Rows of controls are held at the edge that doesn't move.
- The sides fold with a movement only when somebody presses the button for it.
- **Check:** `scripts/checks/jump.mjs` presses every control on 30 pages and compares all positions frame by frame. `scripts/checks/open.mjs` opens every page and lists what moves after its first frame. Wanted movements that show up: Explore scrolls up to its picture after a click on an idea, the Design system page goes to the chapter, Filings fills in the days further down.

## Explore's dots

Flat circles, no shading, no white logos on them, no dish behind them (only when you point at a group). Risers are on top and fallers below, so each circle runs from teal to orange. Circles of one row stand on one line and their names on another. Names are tickers, left out where they'd cross a larger one. "Who moved" is neat columns, with the largest companies as full-width dots at the bottom.

## Parts

Panel (radius 24, no outline, no shadow), dial (`pages/replay.ts`), row, table that keeps its header and first column, choice, tabs, button, chip, company mark (its logo, or its first letters on its own color), small line, price chart, bars, money drawing, menu, dialog, toast with undo, empty page with a next step. All of them are in `src/app/parts.ts`, `chart.ts`, `flow.ts` and `folio.ts`.

## Layout

| Width | What happens |
|---|---|
| Over 1240 | Left 236, middle, right 332. Both sides fold away with a button |
| 1041 to 1240 | Left 212, right 300 |
| 901 to 1040 | The right panel slides in |
| Up to 900 | Tabs at the bottom, both panels slide in |
| Up to 640 | One column, tables keep only the columns that matter |

## Phones and fingers

All of it is in the last block of `app.css`.

- Hover styles only exist where something can hover. A small plugin in `vite.config.ts` wraps them, so write `:hover` as usual.
- Small signs (info marks, small buttons, chips) react 10 to 12 pixels around what you see, on touch screens only.
- Rows that are too long go sideways and fade out at the edge (`data-goes`, `data-came`, set by `edges()` in `main.ts`). Very tall tables use an overlay instead of a mask, because a mask that tall is slow.
- Search takes the whole bar and the whole width while it's in use. A dark sheet lies behind the panels that slide in, and a tap on it closes them.
- Explore: a tap on a circle opens the circle. Among loose dots, a tap first shows a card that says which company it is, with a button to open it, because a finger can't hit a dot of three pixels.
- Home is arranged with the handle in the middle of a card, so everything around it still scrolls the page.
- Texts say "tap" on a touch screen (`tapped()` in `parts.ts`), and keyboard shortcuts are hidden there.
- Explore is 660 to 900 high on phones and has 22 of air between its rows.
- Two or more colors in a chart always have their names above it (`.keys`), because there's no pointing on a phone.

## The name

An outcrop is the place where buried layers of rock come to the surface and you can see them. The app does that with a company's accounts, and the drawing on the main screen is made of layers.

## The logo

Three layers rise out of flat ground and are cut off at the right, which is what an outcrop looks like from the side. **Green, red, yellow, from outside to inside** (`--l4`, `--l2`, `--l1`; cream instead of yellow in dark mode).

It's built from circles and straight lines on a grid of 24: every layer 4 thick, every gap 2, measured as exactly 4.000 and 2.000 from the right end down to where the foot begins. The upper bends share the centre (21.202, 18) with radii 14, 10, 8, 4 and 2, every slope is 65 degrees, and each foot runs out flat on the ground with a radius of 6, 4.5, 3.75, 2.25 and 1.5. At 24 pixels all level edges fall on whole pixels. One color is allowed where three don't work. The name next to it is Saira 20 at weight 560, 8 pixels away. Paths: `LAYERS` in `src/brand.ts`, the tab icon is `public/logo.svg`.

Don't tilt or stretch it, change the order of its colors, or outline it. Keep a quarter of its size free around it.
