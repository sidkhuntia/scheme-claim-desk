import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { skus } from "@/sample/catalogue";
import { parseItemMaster } from "./parse";

describe("parseItemMaster", () => {
  it("reads the sample item master completely", () => {
    const { items, errors } = parseItemMaster(readFileSync("samples/item-master.csv", "utf8"));
    expect(errors).toEqual([]);
    expect(items).toHaveLength(skus.length);
    expect(items[0]).toEqual({
      code: "SUN-GLUBIS-50G",
      name: "Sunrise Glucose Biscuit 50 g",
      brand: "Sunrise Biscuits",
      packSize: 50,
      unit: "g",
      mrpPaise: 44840,
    });
  });

  it("matches column names loosely and takes the pack from the name when the columns are missing", () => {
    const { items, errors } = parseItemMaster("SKU Code,Description,Company,MRP (Rs)\nA1,Dish Wash Liquid 500 ml,Kiran,24.80\n");
    expect(errors).toEqual([]);
    expect(items).toEqual([
      { code: "A1", name: "Dish Wash Liquid 500 ml", brand: "Kiran", packSize: 500, unit: "ml", mrpPaise: 2480 },
    ]);
  });

  it("reports bad rows by number and keeps the good ones", () => {
    const { items, errors } = parseItemMaster(
      "Item Code,Item Name,Brand,Pack Size,Unit,MRP\nA,Thing 1 kg,B,1,kg,10\n,Nameless,B,1,kg,10\nC,Thing,B,x,kg,ten\nA,Dup,B,1,kg,10\nD,No size,B,,,10\n",
    );
    expect(items.map((i) => i.code)).toEqual(["A"]);
    expect(errors.map((e) => e.row)).toEqual([3, 4, 5, 6]);
  });

  it("explains a file that lacks a needed column", () => {
    expect(parseItemMaster("Item Code,Item Name\nA,B\n").errors[0].message).toContain("brand");
  });

  it("handles an empty file", () => {
    expect(parseItemMaster("").errors).toHaveLength(1);
  });
});
