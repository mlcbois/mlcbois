import { JsonLd } from "@/components/seo/JsonLd";
import { absoluteUrl } from "@/server/merchant";

/**
 * Balisage BlogPosting d'un article.
 *
 * L'éditeur renvoie à l'organisation déclarée sur l'accueil (même `@id`) :
 * moteurs de recherche et assistants IA rattachent ainsi l'article à MLC Bois
 * plutôt qu'à un auteur anonyme.
 */
export function BlogPostingJsonLd({
  url,
  title,
  description,
  image,
  datePublished,
  dateModified,
  locale,
}: {
  url: string;
  title: string;
  description: string;
  image?: string;
  datePublished: Date;
  dateModified: Date;
  locale: string;
}) {
  const base = absoluteUrl("/").replace(/\/+$/, "");
  const organization = { "@id": `${base}#organization` };

  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        "@id": `${url}#article`,
        mainEntityOfPage: url,
        url,
        headline: title.slice(0, 110),
        description,
        ...(image ? { image: [absoluteUrl(image)] } : {}),
        datePublished: datePublished.toISOString(),
        // Un article antidaté ne doit pas paraître modifié avant d'avoir été publié.
        dateModified: (dateModified > datePublished ? dateModified : datePublished).toISOString(),
        inLanguage: locale === "en" ? "en" : "fr",
        author: { ...organization, "@type": "Organization", name: "MLC Bois" },
        publisher: { ...organization, "@type": "Organization", name: "MLC Bois" },
        isPartOf: { "@type": "Blog", "@id": `${base}/blog#blog`, name: "Blog MLC Bois" },
      }}
    />
  );
}
