// src/lib/productTitle.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { productDisplayTitle } from "./productTitle";

test("la marque est préfixée quand le nom ne la contient pas", () => {
  assert.equal(productDisplayTitle("MLC Bois", "Hêtre en vrac"), "MLC Bois Hêtre en vrac");
});

test("la marque n'est pas répétée quand le nom la contient", () => {
  assert.equal(
    productDisplayTitle("German Pellets", "Granulés German Pellets, palette de 66 sacs de 15 kg (990 kg)"),
    "Granulés German Pellets, palette de 66 sacs de 15 kg (990 kg)",
  );
});

test("la comparaison ignore la casse, les accents et la ponctuation", () => {
  assert.equal(
    productDisplayTitle("Pini & Kay", "Bûches compressées de chêne Pini & Kay, palette de 960 kg"),
    "Bûches compressées de chêne Pini & Kay, palette de 960 kg",
  );
  assert.equal(productDisplayTitle("FireStixx", "Granulés firestixx, palette"), "Granulés firestixx, palette");
});

test("une marque contenue dans un autre mot n'est pas considérée comme présente", () => {
  assert.equal(productDisplayTitle("Helio", "Granulés Helios"), "Helio Granulés Helios");
});
