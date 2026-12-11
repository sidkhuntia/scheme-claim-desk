// Everything here is invented: the brands, the products, the distributor and its retailers.
export type Brand = { id: string; name: string };
export type Sku = {
  id: string; // also the item code
  brandId: string;
  name: string;
  // the way a Tally stock item is usually typed
  tallyName: string;
  family: string;
  packSize: number;
  unit: "g" | "ml" | "kg" | "l";
  casePaise: number; // price of one billing unit: a case, or a pack for ghee
  gstPct: number;
};

export const DISTRIBUTOR = { name: "Shree Ganesh Distributors, Nashik" };

export const brands: Brand[] = [
  { id: "sun", name: "Sunrise Biscuits" },
  { id: "kir", name: "Kiran Home Care" },
  { id: "nir", name: "Nirmal Dairy" },
];

// [brand, family, packs, unit, case rate in rupees, GST %]
const rows: [string, string, [number, "g" | "ml" | "kg" | "l", number][], number][] = [
  ["sun", "Glucose Biscuit", [[50, "g", 380], [100, "g", 690], [200, "g", 1320], [500, "g", 3150]], 18],
  ["sun", "Marie Gold", [[50, "g", 400], [100, "g", 720], [250, "g", 1640], [500, "g", 3260]], 18],
  ["sun", "Cream Sandwich", [[60, "g", 540], [120, "g", 980], [250, "g", 2010]], 18],
  ["sun", "Butter Cookies", [[100, "g", 860], [200, "g", 1650]], 18],
  ["sun", "Cashew Cookies", [[150, "g", 1480]], 18],
  ["sun", "Rusk", [[200, "g", 1190], [400, "g", 2280]], 18],
  ["sun", "Cheese Crackers", [[75, "g", 640], [150, "g", 1210]], 18],
  ["sun", "Digestive", [[250, "g", 1890], [500, "g", 3620]], 18],
  ["sun", "Salted Crackers", [[100, "g", 780], [200, "g", 1490]], 18],
  ["kir", "Dish Wash Liquid", [[250, "ml", 1320], [500, "ml", 2480], [1, "l", 4650], [5, "l", 9800]], 18],
  ["kir", "Dish Wash Bar", [[130, "g", 960], [300, "g", 2140]], 18],
  ["kir", "Power Wash Detergent Powder", [[500, "g", 2340], [1, "kg", 4420], [2, "kg", 8560], [4, "kg", 16400]], 18],
  ["kir", "Power Wash Detergent Bar", [[200, "g", 1180], [400, "g", 2260]], 18],
  ["kir", "Floor Cleaner", [[500, "ml", 2680], [1, "l", 5100], [5, "l", 11800]], 18],
  ["kir", "Hand Wash", [[200, "ml", 1760], [750, "ml", 5320]], 18],
  ["kir", "Toilet Cleaner", [[500, "ml", 2890], [1, "l", 5480]], 18],
  ["kir", "Glass Cleaner", [[500, "ml", 3050]], 18],
  // ghee is billed per pack; everything else per case
  ["nir", "Pure Ghee", [[200, "ml", 135], [500, "ml", 320], [1, "l", 620]], 12],
  ["nir", "Butter", [[100, "g", 5200], [500, "g", 24500]], 12],
  ["nir", "Paneer", [[200, "g", 3900], [1, "kg", 18200]], 5],
  ["nir", "Milk Powder", [[200, "g", 5400], [500, "g", 12800], [1, "kg", 24600]], 5],
  ["nir", "Cheese Slices", [[200, "g", 6100], [400, "g", 11700]], 12],
  ["nir", "Cheese Spread", [[200, "g", 4700]], 12],
  ["nir", "Curd Cup", [[200, "g", 2100], [400, "g", 3900]], 5],
  ["nir", "Flavoured Milk", [[200, "ml", 3300], [1, "l", 14800]], 12],
  ["nir", "Lassi", [[200, "ml", 2600]], 5],
];

const brandName = (id: string) => brands.find((b) => b.id === id)!.name;
const compact = (n: number, unit: string) => `${n}${unit}`;

export const skus: Sku[] = rows.flatMap(([brandId, family, packs, gstPct]) =>
  packs.map(([packSize, unit, rate]) => {
    const initials = family
      .split(" ")
      .map((w) => w.slice(0, 3))
      .join("")
      .toUpperCase();
    return {
      id: `${brandId.toUpperCase()}-${initials}-${packSize}${unit.toUpperCase()}`,
      brandId,
      name: `${brandName(brandId).split(" ")[0]} ${family} ${packSize} ${unit}`,
      tallyName: `${family.toUpperCase()} ${compact(packSize, unit.toUpperCase())}`,
      family,
      packSize,
      unit,
      casePaise: rate * 100,
      gstPct,
    };
  }),
);

export const skuById = new Map(skus.map((s) => [s.id, s]));
export const skusOf = (brandId: string) => skus.filter((s) => s.brandId === brandId);

export type Retailer = { id: string; name: string; city: string; size: number };

// size is a volume factor: the average retailer is 1
const retailerRows: [string, string, number][] = [
  ["Sharma Stores", "Nashik Road", 1.3], ["Patil Kirana", "Panchavati", 0.8], ["Jadhav General Store", "Satpur", 1.9],
  ["Deshmukh Provision", "Cidco", 0.6], ["Kulkarni Bhandar", "College Road", 2.6], ["More Super Mart", "Gangapur Road", 3.1],
  ["Gaikwad Traders", "Ambad", 1.1], ["Pawar Kirana", "Deolali Camp", 0.5], ["Shinde Stores", "Indira Nagar", 1.5],
  ["Bhosale General", "Dwarka", 0.9], ["Joshi Provision", "Mumbai Naka", 1.2], ["Kale Departmental", "Pathardi Phata", 2.2],
  ["Thakur Stores", "Nashik Road", 0.7], ["Chavan Kirana", "Panchavati", 1.0], ["Salunke Mart", "Satpur", 1.7],
  ["Kadam Traders", "Cidco", 0.4], ["Wagh Super Shop", "College Road", 2.0], ["Bhalerao Stores", "Gangapur Road", 0.85],
  ["Gosavi General", "Ambad", 1.35], ["Nikam Provision", "Deolali Camp", 0.65], ["Ghule Kirana", "Indira Nagar", 1.05],
  ["Sonawane Bhandar", "Dwarka", 1.8], ["Dhumal Stores", "Mumbai Naka", 0.55], ["Borse Traders", "Pathardi Phata", 2.4],
  ["Aher Super Mart", "Nashik Road", 2.9], ["Khairnar General", "Panchavati", 0.95], ["Gawali Provision", "Satpur", 1.25],
  ["Mahajan Departmental", "Cidco", 1.6], ["Sathe Kirana", "College Road", 0.75], ["Rathod Stores", "Gangapur Road", 1.15],
  ["Mali Mart", "Ambad", 0.45], ["Surve Traders", "Deolali Camp", 1.4], ["Lokhande General", "Indira Nagar", 0.6],
  ["Pagare Provision", "Dwarka", 2.1], ["Tambe Kirana", "Mumbai Naka", 0.9], ["Ugale Super Shop", "Pathardi Phata", 1.3],
  ["Bagul Stores", "Nashik Road", 0.7], ["Ahire Bhandar", "Panchavati", 1.75], ["Hire Traders", "Satpur", 0.5],
  ["Kokate General", "Cidco", 1.0],
];

export const retailers: Retailer[] = retailerRows.map(([name, city, size], i) => ({
  id: `ret-${String(i + 1).padStart(2, "0")}`,
  name,
  city,
  size,
}));

export const retailerByName = new Map(retailers.map((r) => [r.name, r]));
