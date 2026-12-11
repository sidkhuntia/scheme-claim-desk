import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const fontDir = (pkg: string) => resolve("node_modules/@fontsource-variable", pkg, "files");

const face = (family: string, file: string, weights: string) =>
  `@font-face { font-family: "${family}"; src: url("${pathToFileURL(file).href}") format("woff2"); font-weight: ${weights}; font-style: normal; }`;

export const FONT_CSS = [
  face("Sample Serif", resolve(fontDir("source-serif-4"), "source-serif-4-latin-wght-normal.woff2"), "200 900"),
  face("Sample Sans", resolve(fontDir("bricolage-grotesque"), "bricolage-grotesque-latin-wght-normal.woff2"), "200 800"),
].join("\n");

export const PAGE_CSS = `
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { font-family: "Sample Serif", Georgia, serif; color: #1b2033; font-size: 10.5pt; line-height: 1.5; font-variant-ligatures: common-ligatures; }
  h1, h2, h3, .sans { font-family: "Sample Sans", Arial, sans-serif; }
`;
