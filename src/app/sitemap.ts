import type { MetadataRoute } from "next";
import { getCategoryPages } from "@/server/store";
import { listPublishedArticles } from "@/server/blog";
import { routing, type Locale } from "@/i18n/routing";
import { localizedUrl } from "@/lib/hreflang";

// Régénéré au plus toutes les heures, en plus du rafraîchissement immédiat
// déclenché par le back-office (blogRevalidate) : un article, un produit ou une
// catégorie modifiés sans passer par lui finissent quand même dans le sitemap.
export const revalidate = 3600;

/**
 * Le français vit à la racine, l'anglais sous /en avec des adresses traduites
 * (/en/delivery, /en/firewood/loose…) : la même fonction que les balises
 * hreflang des pages, pour que le sitemap et les pages déclarent les mêmes URL.
 */
function urlFor(path: string, locale: string): string {
  return localizedUrl(path, locale as Locale);
}

/** Chaque URL déclare ses équivalents dans l'autre langue (hreflang). */
function alternatesFor(path: string): Record<string, string> {
  return Object.fromEntries(routing.locales.map((locale) => [locale, urlFor(path, locale)]));
}

/**
 * Pages statiques sans pendant dynamique — toutes liées depuis le pied de
 * page sur chaque page du site, et aucune ne porte de `noindex`. Absentes du
 * sitemap jusqu'ici, Google ne les découvrait que par le lien plutôt que par
 * une déclaration explicite.
 */
const STATIC_PATHS = [
  "/a-propos",
  "/cgv",
  "/confidentialite",
  "/contact",
  "/faq",
  "/livraison",
  "/mentions-legales",
  "/moyens-de-paiement",
  "/retours",
] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const categories = await getCategoryPages();

  const paths: { path: string; priority: number; changeFrequency: "daily" | "weekly" | "monthly" }[] =
    [{ path: "/", priority: 1, changeFrequency: "daily" }];

  for (const staticPath of STATIC_PATHS) {
    paths.push({ path: staticPath, priority: 0.5, changeFrequency: "monthly" });
  }

  // Page « univers » (/bois-de-chauffage) : une par groupe, pas
  // par catégorie — distincte des pages catégorie ci-dessous.
  const groups = [...new Set(categories.map((category) => category.group))];
  for (const group of groups) {
    paths.push({ path: `/${group}`, priority: 0.7, changeFrequency: "weekly" });
  }

  for (const category of categories) {
    paths.push({
      path: `/${category.group}/${category.slug}`,
      priority: 0.8,
      changeFrequency: "weekly",
    });
    for (const product of category.products) {
      paths.push({
        path: `/${category.group}/${category.slug}/${product.slug}`,
        priority: 0.7,
        changeFrequency: "weekly",
      });
    }
  }

  paths.push({ path: "/blog", priority: 0.6, changeFrequency: "weekly" });

  const now = new Date();

  const entries: MetadataRoute.Sitemap = paths.flatMap(({ path, priority, changeFrequency }) =>
    routing.locales.map((locale) => ({
      url: urlFor(path, locale),
      lastModified: now,
      changeFrequency,
      priority,
      alternates: { languages: alternatesFor(path) },
    })),
  );

  // Articles : une entrée par langue où l'article existe réellement, avec sa
  // vraie date de modification et des alternances limitées à ces langues.
  const [frArticles, enArticles] = await Promise.all([
    listPublishedArticles("fr"),
    listPublishedArticles("en"),
  ]);
  for (const [locale, articles] of [
    ["fr", frArticles],
    ["en", enArticles],
  ] as const) {
    for (const article of articles) {
      const path = `/blog/${article.slug}`;
      entries.push({
        url: urlFor(path, locale),
        lastModified: article.updatedAt,
        changeFrequency: "monthly",
        priority: 0.6,
        alternates: {
          languages: Object.fromEntries(article.locales.map((code) => [code, urlFor(path, code)])),
        },
      });
    }
  }

  return entries;
}
