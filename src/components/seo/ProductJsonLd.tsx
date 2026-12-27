import { JsonLd, type JsonLdValue } from "@/components/seo/JsonLd";
import {
  MERCHANT_CURRENCY,
  MERCHANT_RETURN_POLICY,
  MERCHANT_SHIPPING,
  SHOP_NAME,
  buildMerchantRecord,
  buildMerchantVariantRecord,
  getMerchantProductBySlug,
  merchantProductType,
  type MerchantRecord,
} from "@/server/merchant";
import { COUNTRY_CODES } from "@/lib/countries";
import type { Product } from "@/types/home";

// `MERCHANT_SHIPPING.country` / `MERCHANT_RETURN_POLICY.country` restent à
// "FR" : ce sont les valeurs soumises au flux Google Merchant Center, où le
// pays cible est un réglage du compte, pas une simple case de contenu. Le
// balisage schema.org affiché sur la page n'a pas cette contrainte : il peut
// et doit refléter la zone réellement livrée (voir COUNTRY_CODES), sous
// peine de contredire le texte visible de la page « Livraison ».
const SHIPPING_DESTINATION_COUNTRIES: readonly string[] = COUNTRY_CODES;

// Balisage JSON-LD Product + Offer de la page produit.
//
// Les valeurs proviennent de `buildMerchantRecord()`, exactement comme le flux
// Merchant Center : prix, disponibilité, condition et identifiants ne peuvent donc
// pas diverger entre le flux, le balisage et la page. C'est précisément ce que
// Google contrôle avant d'accepter une fiche (« merchant listing »).
//
// Composant serveur : à placer dans la page produit, sans autre prop que le produit.

interface ProductJsonLdProps {
  /** Le produit tel que la page le rend déjà (note et nombre d'avis compris). */
  product: Pick<Product, "slug" | "rating" | "reviewCount">;
}

/** Valeur schema.org correspondant à la disponibilité du flux. */
const AVAILABILITY_URL: Record<string, string> = {
  in_stock: "https://schema.org/InStock",
  out_of_stock: "https://schema.org/OutOfStock",
  preorder: "https://schema.org/PreOrder",
  backorder: "https://schema.org/BackOrder",
};

/** Valeur schema.org correspondant à l'état du produit. */
const CONDITION_URL: Record<string, string> = {
  new: "https://schema.org/NewCondition",
  refurbished: "https://schema.org/RefurbishedCondition",
  used: "https://schema.org/UsedCondition",
};

/** Classes énergétiques UE, dans la nomenclature schema.org. */
const EU_ENERGY_CATEGORY: Record<string, string> = {
  "A+++": "https://schema.org/EUEnergyEfficiencyCategoryA3Plus",
  "A++": "https://schema.org/EUEnergyEfficiencyCategoryA2Plus",
  "A+": "https://schema.org/EUEnergyEfficiencyCategoryA1Plus",
  A: "https://schema.org/EUEnergyEfficiencyCategoryA",
  B: "https://schema.org/EUEnergyEfficiencyCategoryB",
  C: "https://schema.org/EUEnergyEfficiencyCategoryC",
  D: "https://schema.org/EUEnergyEfficiencyCategoryD",
  E: "https://schema.org/EUEnergyEfficiencyCategoryE",
  F: "https://schema.org/EUEnergyEfficiencyCategoryF",
  G: "https://schema.org/EUEnergyEfficiencyCategoryG",
};

/** Le nom de la propriété GTIN dépend de sa longueur (gtin8/12/13/14). */
function gtinProperties(gtin: string | undefined): Record<string, JsonLdValue | undefined> {
  if (!gtin) return {};
  const key =
    gtin.length === 8 ? "gtin8" : gtin.length === 12 ? "gtin12" : gtin.length === 14 ? "gtin14" : "gtin13";
  return { [key]: gtin, gtin };
}

/** Prix d'un enregistrement en euros, au format « 117.00 ». */
function euros(feedPrice: string): string {
  return feedPrice.split(" ")[0];
}

/**
 * Offre schema.org construite à partir d'un enregistrement du flux : prix, prix
 * barré, disponibilité et livraison ne peuvent pas diverger du flux Merchant.
 */
function offerFor(record: MerchantRecord): Record<string, JsonLdValue | undefined> {
  // En promotion, le flux porte le prix barré dans price et le prix payé dans
  // sale_price ; schema.org veut l'inverse : price = prix payé, l'ancien prix
  // devenant un StrikethroughPrice, comme le demande Google.
  const paid = record.salePrice ?? record.price;

  const offer: Record<string, JsonLdValue | undefined> = {
    "@type": "Offer",
    url: record.link,
    priceCurrency: MERCHANT_CURRENCY,
    price: euros(paid),
    priceValidUntil: record.priceValidUntil,
    availability: AVAILABILITY_URL[record.availability],
    itemCondition: CONDITION_URL[record.condition],
    seller: { "@type": "Organization", name: SHOP_NAME },
  };

  if (record.salePrice) {
    offer.priceSpecification = {
      "@type": "UnitPriceSpecification",
      priceType: "https://schema.org/StrikethroughPrice",
      price: euros(record.price),
      priceCurrency: MERCHANT_CURRENCY,
    };
  }

  if (record.shipping) {
    offer.shippingDetails = {
      "@type": "OfferShippingDetails",
      shippingRate: {
        "@type": "MonetaryAmount",
        value: "0.00",
        currency: MERCHANT_CURRENCY,
      },
      shippingDestination: {
        "@type": "DefinedRegion",
        addressCountry: [...SHIPPING_DESTINATION_COUNTRIES],
      },
      deliveryTime: {
        "@type": "ShippingDeliveryTime",
        handlingTime: {
          "@type": "QuantitativeValue",
          minValue: MERCHANT_SHIPPING.minHandlingDays,
          maxValue: MERCHANT_SHIPPING.maxHandlingDays,
          unitCode: "DAY",
        },
        transitTime: {
          "@type": "QuantitativeValue",
          minValue: MERCHANT_SHIPPING.minTransitDays,
          maxValue: MERCHANT_SHIPPING.maxTransitDays,
          unitCode: "DAY",
        },
      },
    };
  }

  offer.hasMerchantReturnPolicy = {
    "@type": "MerchantReturnPolicy",
    applicableCountry: [...SHIPPING_DESTINATION_COUNTRIES],
    returnPolicyCategory: MERCHANT_RETURN_POLICY.category,
    merchantReturnDays: MERCHANT_RETURN_POLICY.days,
    returnFees: MERCHANT_RETURN_POLICY.fees,
  };

  return offer;
}

export async function ProductJsonLd({ product }: ProductJsonLdProps) {
  if (!product.slug) return null;

  const row = await getMerchantProductBySlug(product.slug);
  if (!row) return null;

  const record = buildMerchantRecord(row);
  const variants = row.variants ?? [];

  const data: Record<string, JsonLdValue | undefined> = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${record.link}#product`,
    name: record.title,
    description: record.description,
    image: record.imageLink ? [record.imageLink] : undefined,
    sku: row.sku,
    mpn: record.mpn,
    ...gtinProperties(record.gtin),
    brand: { "@type": "Brand", name: row.brand },
    category: merchantProductType(row),
    url: record.link,
  };

  if (variants.length === 0) {
    data.offers = offerFor(record);
  } else {
    // Produit à variations : un ProductGroup dont chaque variation porte son
    // propre prix et son URL de présélection — les mêmes que les offres du flux.
    const variantRecords = variants.map((variant) => buildMerchantVariantRecord(row, variant));
    data["@type"] = "ProductGroup";
    data.productGroupID = variantRecords[0].itemGroupId;
    data.variesBy = variantRecords[0].size ? "https://schema.org/size" : "https://schema.org/material";
    data.hasVariant = variantRecords.map((variantRecord) => ({
      "@type": "Product",
      name: variantRecord.title,
      sku: variantRecord.id,
      url: variantRecord.link,
      image: variantRecord.imageLink ? [variantRecord.imageLink] : undefined,
      size: variantRecord.size,
      material: variantRecord.material,
      inProductGroupWithID: variantRecord.itemGroupId,
      offers: offerFor(variantRecord),
    }));
  }

  // La note n'est publiée que lorsqu'elle repose sur de vrais avis affichés sur la
  // page : Google interdit les notes agrégées sans avis correspondants.
  if (typeof product.rating === "number" && (product.reviewCount ?? 0) > 0) {
    data.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: product.rating.toFixed(1),
      reviewCount: product.reviewCount ?? 0,
      bestRating: 5,
      worstRating: 1,
    };
  }

  if (record.productHighlights.length > 0) {
    data.additionalProperty = record.productHighlights.map((highlight) => ({
      "@type": "PropertyValue",
      name: "Caractéristique",
      value: highlight,
    }));
  }

  // Balisage schema.org, distinct de l'attribut `energy_efficiency_class` du flux
  // Merchant (retiré pour l'UE depuis avril 2025, voir buildMerchantRecord) : la
  // classe reste une donnée de la fiche produit, lue directement sur `row`.
  const energyCategory = EU_ENERGY_CATEGORY[row.energyEfficiencyClass ?? ""];
  if (energyCategory) {
    data.hasEnergyConsumptionDetails = {
      "@type": "EnergyConsumptionDetails",
      hasEnergyEfficiencyCategory: energyCategory,
    };
  }

  return <JsonLd data={data} />;
}
