export type Block =
  | { t: "h" | "p" | "li"; text: string }
  | { t: "table"; rows: string[][] }
  | { t: "pagebreak" };

export type Circular = {
  id: string;
  file: string;
  // "photo" circulars are rendered as a skewed picture with no text layer, like a WhatsApp forward
  kind: "pdf" | "photo";
  brandId: string;
  blocks: Block[];
};

const to = (region: string): Block => ({ t: "p", text: `To: All Distributors, ${region}` });
const sample = (company: string): Block => ({
  t: "p",
  text: `Sample document for Scheme Claim Desk. ${company}, the people and every number in it are invented.`,
});

export const circulars: Circular[] = [
  {
    id: "sun-dec-slab",
    file: "sunrise-dec-slab.pdf",
    kind: "pdf",
    brandId: "sun",
    blocks: [
      { t: "h", text: "Sunrise Biscuits Pvt Ltd" },
      { t: "p", text: "Trade Circular SB/TC/2026/118 dated 24 November 2026" },
      to("Maharashtra"),
      { t: "h", text: "December 2026 Slab Discount Scheme" },
      { t: "p", text: "Scheme Code SUN-DEC-SLAB" },
      {
        t: "p",
        text: "We are pleased to announce a monthly slab discount for retailers on Glucose Biscuit and Marie Gold, all pack sizes excluding 50 g packs.",
      },
      { t: "p", text: "Scheme period: 1 December 2026 to 31 December 2026, both days included." },
      {
        t: "table",
        rows: [
          ["Retailer net purchase in the month", "Discount"],
          ["Rs 50,000 and above", "2% on net value"],
          ["Rs 1,00,000 and above", "3% on net value"],
        ],
      },
      { t: "pagebreak" },
      { t: "h", text: "Terms and conditions" },
      {
        t: "li",
        text: "1. The slab is on net value before GST of Glucose Biscuit and Marie Gold purchased by a retailer in the calendar month.",
      },
      { t: "li", text: "2. This scheme is not valid with any other ongoing scheme." },
      {
        t: "li",
        text: "3. The discount must be passed on the retailer invoice. Distributors may submit claims with retailer-wise details by 15 January 2027.",
      },
      { t: "li", text: "4. Claims without the retailer-wise support sheet will not be processed." },
      { t: "p", text: "For Sunrise Biscuits Pvt Ltd, Regional Sales Manager" },
      sample("The company"),
    ],
  },
  {
    id: "kir-dw-q4",
    file: "kiran-dishwash-q4.jpg",
    kind: "photo",
    brandId: "kir",
    blocks: [
      { t: "h", text: "Kiran Home Care Ltd" },
      { t: "p", text: "Scheme Circular KHC/DW/Q4/07 dated 28 September 2026" },
      to("Nashik Region"),
      { t: "h", text: "Dish Wash Range: Quarter 4 Trade Discount" },
      { t: "p", text: "Scheme Code KIR-DW-Q4" },
      {
        t: "p",
        text: "Kiran Dish Wash Liquid and Kiran Dish Wash Bar, all packs, get 4% discount on invoice value.",
      },
      { t: "p", text: "Valid from 1 October 2026 till 31 December 2026." },
      { t: "p", text: "Distributors must pass the discount to retailers on the invoice." },
      { t: "p", text: "Claims to be filed within 30 days of the scheme end with retailer-wise details." },
      sample("The company"),
    ],
  },
  {
    id: "nir-ghee-b10g1",
    file: "nirmal-ghee-buy10-get1.pdf",
    kind: "pdf",
    brandId: "nir",
    blocks: [
      { t: "h", text: "Nirmal Dairy Products Ltd" },
      { t: "p", text: "Circular ND/TS/2026/041 dated 25 September 2026" },
      to("Maharashtra"),
      { t: "h", text: "Buy 10 Get 1 Free on Nirmal Pure Ghee 500 ml" },
      { t: "p", text: "Scheme Code NIR-GHEE-B10G1" },
      {
        t: "p",
        text: "On every 10 packs of Nirmal Pure Ghee 500 ml billed to a retailer, 1 pack is given free on the same invoice.",
      },
      { t: "p", text: "The scheme runs from 1 October 2026 to 27 December 2026." },
      { t: "p", text: "Free goods are billed at zero value on the invoice line. Claims by 10 January 2027." },
      sample("The company"),
    ],
  },
  {
    id: "sun-oct-12",
    file: "sunrise-cream-nov-OLD.pdf",
    kind: "pdf",
    brandId: "sun",
    blocks: [
      { t: "h", text: "Sunrise Biscuits Pvt Ltd" },
      { t: "p", text: "Trade Circular SB/TC/2026/097 dated 26 October 2026" },
      to("Maharashtra"),
      { t: "h", text: "November 2026 Cream Sandwich Scheme" },
      { t: "p", text: "Scheme Code SUN-OCT-12" },
      {
        t: "p",
        text: "Cream Sandwich, all pack sizes, flat 3% discount on net value before GST.",
      },
      { t: "p", text: "Scheme period: 1 November 2026 to 30 November 2026." },
      sample("The company"),
    ],
  },
  {
    id: "sun-nov-14",
    file: "sunrise-cream-nov-REVISED.pdf",
    kind: "pdf",
    brandId: "sun",
    blocks: [
      { t: "h", text: "Sunrise Biscuits Pvt Ltd" },
      { t: "p", text: "Trade Circular SB/TC/2026/103 dated 8 November 2026" },
      to("Maharashtra"),
      { t: "h", text: "Revised November 2026 Cream Sandwich Scheme" },
      { t: "p", text: "Revised Scheme Code SUN-NOV-14" },
      {
        t: "p",
        text: "This circular supersedes Scheme Code SUN-OCT-12. Scheme Code SUN-OCT-12 stands withdrawn with effect from 9 November 2026.",
      },
      {
        t: "p",
        text: "Cream Sandwich, all pack sizes, flat 4% discount on net value before GST.",
      },
      { t: "p", text: "Scheme period: 9 November 2026 to 30 November 2026. Distributors may file claims by 10 December 2026." },
      sample("The company"),
    ],
  },
  {
    id: "kir-det-slab",
    file: "kiran-detergent-slab.pdf",
    kind: "pdf",
    brandId: "kir",
    blocks: [
      { t: "h", text: "Kiran Home Care Ltd" },
      { t: "p", text: "Scheme Circular KHC/PW/Q4/02 dated 30 September 2026" },
      to("Nashik Region"),
      { t: "h", text: "Power Wash Monthly Slab Discount" },
      { t: "p", text: "Scheme Code KIR-DET-SLAB" },
      {
        t: "p",
        text: "Retailers buying Power Wash Detergent Powder and Power Wash Detergent Bar, all packs, earn a monthly slab discount.",
      },
      { t: "p", text: "Scheme period: 1 October 2026 to 31 December 2026." },
      {
        t: "table",
        rows: [
          ["Monthly net purchase (excluding GST)", "Discount"],
          ["Rs 30,000 and above", "2.5% on net value"],
          ["Rs 75,000 and above", "4% on net value"],
        ],
      },
      { t: "p", text: "Claims by 15 January 2027." },
      sample("The company"),
    ],
  },
  {
    id: "nir-display",
    file: "nirmal-freezer-display-contest.pdf",
    kind: "pdf",
    brandId: "nir",
    blocks: [
      { t: "h", text: "Nirmal Dairy Products Ltd" },
      { t: "p", text: "Circular ND/TS/2026/052 dated 1 October 2026" },
      to("Maharashtra"),
      { t: "h", text: "Freezer Display Contest" },
      { t: "p", text: "Scheme Code NIR-FRZ-DISP" },
      {
        t: "p",
        text: "Retailers with a Nirmal-branded freezer holding at least 80% Nirmal stock earn Rs 2,000 per outlet per month, verified by a dated photo.",
      },
      { t: "p", text: "Scheme period: 1 October 2026 to 31 December 2026." },
      sample("The company"),
    ],
  },
];

// The text of each page as the quote verifier sees it: blocks on separate lines, a table row on one.
export function circularPages(c: Circular): string[] {
  const pages: string[][] = [[]];
  for (const b of c.blocks) {
    if (b.t === "pagebreak") pages.push([]);
    else if (b.t === "table") for (const row of b.rows) pages.at(-1)!.push(row.join(" "));
    else pages.at(-1)!.push(b.text);
  }
  return pages.map((lines) => lines.join("\n"));
}
