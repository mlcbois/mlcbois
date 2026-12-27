import { COMPANY } from "@/content/legal";
import { localizedUrl } from "@/lib/hreflang";
import { shippingMethodFor } from "@/lib/cart";
import { listPublishedArticles } from "@/server/blog";
import { getCategoryPages } from "@/server/store";
import { productMetaTitleName } from "@/lib/productTitle";

/**
 * /llms.txt — présentation de la boutique pour les assistants d'IA (ChatGPT,
 * Claude, Perplexity, Gemini…), au format proposé sur llmstxt.org : un titre,
 * un résumé, puis des listes de liens commentés.
 *
 * Généré depuis le catalogue pour que les prix et les rayons restent exacts :
 * un fichier statique aurait divergé au premier changement de prix. Les faits
 * repris ici (délais, unité, livraison) sont ceux du reste du site.
 */
export const revalidate = 3600;

function euros(cents: number): string {
  return `${(cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

export async function GET(): Promise<Response> {
  const [categories, articles] = await Promise.all([getCategoryPages(), listPublishedArticles("fr")]);
  const standard = shippingMethodFor("standard");
  const express = shippingMethodFor("express");
  const url = (path: string) => localizedUrl(path, "fr");

  const lines: string[] = [
    "# MLC Bois",
    "",
    `> Boutique en ligne française de bois de chauffage : bûches de hêtre et de chêne séchées en séchoir (humidité sur brut inférieure à 18 %), en vrac ou sur palette, granulés de bois et bûches compressées. Livraison par nos soins en France métropolitaine et dans certaines villes de Belgique, déchargement compris. Prix au stère, TVA de 10 % comprise.`,
    "",
    "## Faits essentiels",
    "",
    `- Livraison standard offerte, sans minimum de commande, sous ${standard.minDays} à ${standard.maxDays} jours ouvrés ; livraison express ${euros(express.cents)} en 24 à 48 h.`,
    "- Déchargement compris, sans frais supplémentaire ; les palettes sont amenées au transpalette jusqu'au lieu de stockage.",
    "- Unité de vente du bois bûche : le stère (1 m³ de bûches rangées). 1 stère ≈ 1,4 m³ apparent (MAP) une fois versé en vrac ≈ 0,6 m³ de bois réel.",
    "- Bois séché 72 heures en séchoir à 75 °C ; chaque lot est mesuré et le relevé d'humidité accompagne la livraison.",
    "- Paiement par virement bancaire préalable. Droit de rétractation de 14 jours.",
    `- Société : ${COMPANY.name}, ${COMPANY.legalForm}, ${COMPANY.street}, ${COMPANY.city}. ${COMPANY.register}. Téléphone ${COMPANY.phone}, ${COMPANY.email}.`,
    "",
    "## Catalogue",
    "",
  ];

  for (const category of categories) {
    if (category.products.length === 0) continue;
    const prices = category.products.map((p) => p.priceCents ?? 0).filter((c) => c > 0);
    const from = prices.length > 0 ? ` — dès ${euros(Math.min(...prices))}` : "";
    lines.push(`- [${category.label}](${url(`/${category.group}/${category.slug}`)})${from} : ${category.description}`);
    for (const product of category.products) {
      const price = product.priceCents ? ` — ${euros(product.priceCents)}` : "";
      // La marque maison n'est pas répétée : le fichier entier parle de MLC Bois.
      const title = productMetaTitleName(product.brand, product.name);
      lines.push(`  - [${title}](${url(product.href)})${price}`);
    }
  }

  lines.push(
    "",
    "## Informations pratiques",
    "",
    `- [Livraison](${url("/livraison")}) : zones, délais, déchargement.`,
    `- [Questions fréquentes](${url("/faq")}) : quantités, longueurs, humidité, stockage.`,
    `- [Moyens de paiement](${url("/moyens-de-paiement")})`,
    `- [Conditions générales de vente](${url("/cgv")})`,
    `- [Retours et réclamations](${url("/retours")})`,
    `- [À propos](${url("/a-propos")})`,
    `- [Contact](${url("/contact")})`,
  );

  if (articles.length > 0) {
    lines.push("", "## Guides d'achat", "");
    for (const article of articles) {
      lines.push(`- [${article.content.title}](${url(`/blog/${article.slug}`)}) : ${article.content.excerpt}`);
    }
  }

  lines.push("", "## Optional", "", `- [English version](${localizedUrl("/", "en")})`, "");

  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
