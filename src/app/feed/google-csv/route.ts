import {
  buildMerchantRecords,
  loadMerchantProducts,
  type MerchantRecord,
} from "@/server/merchant";
import { filterForFeed, getMerchantSelection } from "@/server/merchantSelection";

// Même flux produits, au format tabulé (TSV) — l'autre format accepté par
// Merchant Center. Google recommande explicitement le TSV plutôt que le CSV :
// les valeurs répétées (product_highlight) contiennent souvent des virgules.
//
// À déclarer dans Merchant Center comme source de données planifiée :
//   https://mlc-bois.com/feed/google-csv

export const dynamic = "force-dynamic";

/**
 * Colonnes du fichier. Les attributs composés utilisent la syntaxe
 * « attribut(sous-attribut:sous-attribut) » définie par Google.
 */
const COLUMNS = [
  "id",
  "item_group_id",
  "title",
  "description",
  "link",
  "image_link",
  "additional_image_link",
  "availability",
  "price",
  "sale_price",
  "sale_price_effective_date",
  "unit_pricing_measure",
  "unit_pricing_base_measure",
  "brand",
  "gtin",
  "mpn",
  "identifier_exists",
  "condition",
  "google_product_category",
  "product_type",
  "adult",
  "is_bundle",
  "multipack",
  "size",
  "material",
  "certification(certification_authority:certification_name:certification_code)",
  "age_group",
  "gender",
  "product_highlight",
  "shipping(country:service:price:min_handling_time:max_handling_time:min_transit_time:max_transit_time)",
  "shipping_weight",
  "ships_from_country",
  "custom_label_0",
  "custom_label_1",
] as const;

/** Une cellule TSV ne peut contenir ni tabulation ni retour à la ligne. */
function cell(value: string | number | undefined): string {
  if (value === undefined || value === null) return "";
  return String(value).replace(/[\t\r\n]+/g, " ").trim();
}

/**
 * Valeurs répétées : séparées par des virgules, chaque valeur contenant une
 * virgule ou un guillemet étant encadrée de guillemets doubles.
 */
function repeated(values: string[]): string {
  return values
    .map((value) => {
      const clean = cell(value);
      return /[",]/.test(clean) ? `"${clean.replace(/"/g, '""')}"` : clean;
    })
    .filter(Boolean)
    .join(",");
}

function row(record: MerchantRecord): string {
  const shipping = record.shipping
    ? [
        record.shipping.country,
        record.shipping.service,
        record.shipping.price,
        record.shipping.minHandlingTime,
        record.shipping.maxHandlingTime,
        record.shipping.minTransitTime,
        record.shipping.maxTransitTime,
      ].join(":")
    : "";

  const certification = record.certification
    ? [record.certification.authority, record.certification.name, record.certification.code].join(":")
    : "";

  const values: (string | number | undefined)[] = [
    record.id,
    record.itemGroupId,
    record.title,
    record.description,
    record.link,
    record.imageLink,
    // En tabulé, les vues complémentaires tiennent dans une colonne, séparées par des virgules
    record.additionalImageLinks.join(","),
    record.availability,
    record.price,
    record.salePrice,
    record.salePriceEffectiveDate,
    record.unitPricingMeasure,
    record.unitPricingBaseMeasure,
    record.brand,
    record.gtin,
    record.mpn,
    record.identifierExists,
    record.condition,
    record.googleProductCategory,
    record.productType,
    record.adult,
    record.isBundle,
    record.multipack,
    record.size,
    record.material,
    certification,
    record.ageGroup,
    record.gender,
    repeated(record.productHighlights),
    shipping,
    record.shippingWeight,
    record.shipsFromCountry,
    record.customLabel0,
    record.customLabel1,
  ];

  return values.map(cell).join("\t");
}

export async function GET(): Promise<Response> {
  const [products, selection] = await Promise.all([
    loadMerchantProducts(),
    getMerchantSelection(),
  ]);
  const lines = [
    COLUMNS.join("\t"),
    ...filterForFeed(products, selection).flatMap((product) => buildMerchantRecords(product).map(row)),
  ];

  return new Response(`${lines.join("\n")}\n`, {
    headers: {
      "Content-Type": "text/tab-separated-values; charset=utf-8",
      "Content-Disposition": 'inline; filename="mlc-bois-google-feed.tsv"',
      "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
      "X-Robots-Tag": "noindex",
    },
  });
}
