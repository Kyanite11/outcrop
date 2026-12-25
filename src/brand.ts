/** The working name. Change it here and in index.html. */
export const NAME = "Outcrop";

/** The mark: three layers of rock that come to the surface, in green, red and yellow. Drawn on a grid of 24, from circles and straight lines only.
    A layer is 4 thick and a gap 2, everywhere above the foot. The upper bends share one centre (21.202, 18) with radii 14, 10, 8, 4 and 2,
    every slope is 65 degrees, and every foot runs out flat on the ground at 20. At 24 pixels all level edges fall on whole pixels. */
export const LAYERS = `<path d="M1 20A6 6 0 0 0 6.438 16.536L8.514 12.083A14 14 0 0 1 21.202 4H23V8H21.202A10 10 0 0 0 12.139 13.774L10.448 17.402A4.5 4.5 0 0 1 6.369 20z" style="fill:var(--l4)"/><path d="M9.054 20A3.75 3.75 0 0 0 12.452 17.835L13.952 14.619A8 8 0 0 1 21.202 10H23V14H21.202A4 4 0 0 0 17.577 16.31L16.462 18.701A2.25 2.25 0 0 1 14.423 20z" style="fill:var(--l2)"/><path d="M17.107 20A1.5 1.5 0 0 0 18.467 19.134L19.39 17.155A2 2 0 0 1 21.202 16H23V20z" style="fill:var(--l1)"/>`;
/** The circles it's built from, for the design system page. */
export const BUILD = `${[14, 10, 8, 4, 2].map((r) => `<circle cx="21.202" cy="18" r="${r}"/>`).join("")}${[[1, 14], [6.369, 15.5], [9.054, 16.25], [14.423, 17.75], [17.107, 18.5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${20 - y}"/>`).join("")}`;
export const MARK = `<svg viewBox="0 0 24 24" aria-hidden="true">${LAYERS}</svg>`;
