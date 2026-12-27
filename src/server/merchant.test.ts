// src/server/merchant.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  auditMerchantProduct,
  buildMerchantRecord,
  buildMerchantRecords,
  merchantMultipack,
  variantAttribute,
  merchantDescription,
  type MerchantProduct,
} from "./merchant";

/** Produit minimal, complété au cas par cas dans chaque test. */
function produit(surcharge: Partial<MerchantProduct> = {}): MerchantProduct {
  return {
    id: "p1",
    brand: "MLC Bois",
    name: "Hêtre 25 cm",
    slug: "hetre-25-cm",
    sku: "MLCBOISHET",
    shortDescription: "Bûches de hêtre.",
    description: "Bûches de hêtre.",
    bullets: JSON.stringify(["Humidité sous 18 %", "Longueur 25 cm"]),
    gtin: null,
    mpn: null,
    condition: "new",
    googleProductCategory: "",
    shippingWeightGrams: null,
    energyEfficiencyClass: null,
    eprelCode: null,
    image: "/images/hetre.jpg",
    images: "[]",
    priceCents: 25000,
    oldPriceCents: null,
    stock: 4,
    active: true,
    category: {
      slug: "vrac",
      label: "Bois en vrac",
      description: "Bois de chauffage livré en vrac.",
      image: "/images/vrac.jpg",
      group: { slug: "bois-de-chauffage", label: "Bois de chauffage" },
    },
    ...surcharge,
  } as MerchantProduct;
}

const MOTS_ALLEMANDS = [
  "von",
  "Ausstattung",
  "Zustand",
  "fabrikneu",
  "originalverpackt",
  "Aktion",
  "Beschreibung",
  "Zeichen",
  "Klassifizierung",
  "Versand",
  "Energielabel",
  "Pflichtfelder",
  "Preis",
];

test("le repli de description ne contient aucun mot allemand", () => {
  // Description sous 80 caractères : c'est le seul cas qui déclenche le repli.
  const texte = merchantDescription(produit({ description: "Bûches.", shortDescription: "Bûches." }));
  for (const mot of MOTS_ALLEMANDS) {
    assert.ok(
      !new RegExp(`\\b${mot}\\b`).test(texte),
      `« ${mot} » ne doit plus apparaître dans : ${texte}`,
    );
  }
});

test("le repli reprend les bullets et l'état du produit", () => {
  const texte = merchantDescription(produit({ description: "Bûches.", shortDescription: "Bûches." }));
  assert.ok(texte.includes("Humidité sous 18 %"), texte);
  assert.ok(texte.includes("neuf"), texte);
});

test("une description déjà fournie n'est pas remplacée par le repli", () => {
  const longue = "Bûches de hêtre fendues à 25 cm, séchées sous 18 % d'humidité sur brut, prêtes à brûler.";
  assert.equal(merchantDescription(produit({ description: longue })), longue);
});

test("customLabel1 est en français sur un produit en promotion", () => {
  const record = buildMerchantRecord(produit({ priceCents: 20000, oldPriceCents: 25000 }));
  assert.equal(record.customLabel1, "Promotion");
});

test("customLabel1 reste vide hors promotion", () => {
  const record = buildMerchantRecord(produit());
  assert.equal(record.customLabel1, undefined);
});

test("le message d'audit sur une description trop courte ne contient aucun mot allemand", () => {
  // 97 caractères : au-dessus du seuil de repli (80, donc la description propre
  // est conservée telle quelle) mais sous le seuil recommandé de l'audit (160,
  // donc l'avertissement "description" se déclenche).
  const courte =
    "Bûches de hêtre sélectionnées, fendues et séchées, prêtes à l'emploi pour insert ou poêle à bois.";
  assert.equal(courte.length, 97);

  const audit = auditMerchantProduct(produit({ description: courte, shortDescription: courte }));
  const probleme = audit.issues.find((issue) => issue.attribute === "description");
  assert.ok(probleme, "l'audit doit signaler la description trop courte");

  for (const mot of MOTS_ALLEMANDS) {
    assert.ok(
      !new RegExp(`\\b${mot}\\b`).test(probleme!.message),
      `« ${mot} » ne doit plus apparaître dans : ${probleme!.message}`,
    );
  }
  assert.ok(probleme!.message.includes("97"), probleme!.message);
});

// ---- Titres, lots et variations ----

test("le titre du flux ne répète pas une marque déjà présente dans le nom", () => {
  const record = buildMerchantRecord(
    produit({ brand: "German Pellets", name: "Granulés German Pellets, palette de 66 sacs de 15 kg (990 kg)" }),
  );
  assert.equal(record.title, "Granulés German Pellets, palette de 66 sacs de 15 kg (990 kg)");
});

test("une palette de sacs d'une marque tierce part en multipack", () => {
  const p = produit({ brand: "Helios", name: "Granulés Helios, palette de 65 sacs de 15 kg (975 kg)" });
  assert.equal(merchantMultipack(p), 65);
  assert.equal(buildMerchantRecord(p).multipack, 65);
});

test("la marque de la boutique n'est jamais déclarée en multipack", () => {
  assert.equal(merchantMultipack(produit({ name: "Palette de 66 sacs" })), undefined);
});

test("un produit sans variation reste une seule offre", () => {
  const records = buildMerchantRecords(produit());
  assert.equal(records.length, 1);
  assert.equal(records[0].itemGroupId, undefined);
});

test("chaque variation devient une offre avec son prix, son lien et un groupe commun", () => {
  const records = buildMerchantRecords(
    produit({
      name: "Hêtre en vrac",
      slug: "hetre-en-vrac",
      priceCents: 11700,
      variants: [
        { id: "v25", label: "25 cm", priceCents: 12800, oldPriceCents: null },
        { id: "v50", label: "50 cm", priceCents: 11700, oldPriceCents: null },
      ],
    }),
  );
  assert.deepEqual(
    records.map((r) => [r.id, r.price, r.size, r.itemGroupId]),
    [
      ["hetre-en-vrac-25-cm", "128.00 EUR", "25 cm", "hetre-en-vrac"],
      ["hetre-en-vrac-50-cm", "117.00 EUR", "50 cm", "hetre-en-vrac"],
    ],
  );
  assert.ok(records[0].link.endsWith("/bois-de-chauffage/vrac/hetre-en-vrac?variante=v25"));
  assert.equal(records[0].title, "Bois de chauffage hêtre en vrac, bûches de 25 cm – MLC Bois");
});

test("une essence est déclarée en matière, une longueur en taille", () => {
  assert.deepEqual(variantAttribute("Hêtre"), { material: "Hêtre" });
  assert.deepEqual(variantAttribute("33 cm"), { size: "33 cm" });
});

test("les identifiants d'offre des variations restent sous 50 caractères", () => {
  const [record] = buildMerchantRecords(
    produit({
      slug: "bois-de-chauffage-25cm-palette-1-8-steres-tres-long-slug",
      variants: [{ id: "v1", label: "Chêne", priceCents: 24800, oldPriceCents: null }],
    }),
  );
  assert.ok(record.id.length <= 50, record.id);
  assert.ok(record.id.endsWith("-chene"));
});

test("palette de la boutique : essence après « Bois de chauffage », marque à la fin", () => {
  const [record] = buildMerchantRecords(
    produit({
      name: "Bois de chauffage 25 cm, palette de 1,8 stères",
      slug: "bois-de-chauffage-25cm-palette-1-8-steres",
      variants: [{ id: "v1", label: "Hêtre", priceCents: 25500, oldPriceCents: null }],
    }),
  );
  assert.equal(record.title, "Bois de chauffage hêtre 25 cm, palette de 1,8 stères – MLC Bois");
});

test("pas de prix au kilo pour le bois bûche de la boutique, au poids estimé", () => {
  const [propre] = buildMerchantRecords(produit({ shippingWeightGrams: 480000 }));
  assert.equal(propre.unitPricingMeasure, undefined);
  assert.equal(propre.unitPricingBaseMeasure, undefined);
  const [granules] = buildMerchantRecords(
    produit({ brand: "COGRA", name: "Granulés COGRA, palette de 70 sacs de 15 kg (1 050 kg)", shippingWeightGrams: 1050000 }),
  );
  assert.equal(granules.unitPricingMeasure, "1050kg");
  assert.equal(granules.unitPricingBaseMeasure, "1kg");
});
