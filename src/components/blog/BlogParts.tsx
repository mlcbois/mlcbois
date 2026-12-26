import Image from "next/image";
import { ArrowRight, CalendarDays, Clock } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { stripMarks } from "@/lib/richText";
import type { BlogArticle } from "@/server/blog";
import type { BlogLocale } from "@/server/blogPostInput";

/**
 * Éléments partagés par la liste des articles et la page d'un article.
 * Les libellés sont écrits ici plutôt que dans les fichiers de messages, comme
 * pour les pages légales : une poignée de chaînes ne justifie pas d'élargir le
 * dictionnaire.
 */

export const BLOG_LABELS = {
  fr: {
    blog: "Blog",
    home: "Accueil",
    heading: "Le blog MLC Bois",
    lead: "Conseils de chauffage au bois, choix des essences, stockage et entretien : nos guides pour bien se chauffer.",
    empty: "Aucun article publié pour le moment. Revenez bientôt !",
    readMore: "Lire l'article",
    readingTime: (minutes: number) => `${minutes} min de lecture`,
    back: "Tous les articles",
    ctaTitle: "Besoin de bois de chauffage ?",
    ctaText: "Bois séché en séchoir, humidité sous 18 % mesurée à chaque livraison.",
    ctaButton: "Voir le catalogue",
  },
  en: {
    blog: "Blog",
    home: "Home",
    heading: "The MLC Bois blog",
    lead: "Wood heating tips, choosing species, storage and maintenance: our guides to heating well.",
    empty: "No articles published yet. Come back soon!",
    readMore: "Read the article",
    readingTime: (minutes: number) => `${minutes} min read`,
    back: "All articles",
    ctaTitle: "Need firewood?",
    ctaText: "Kiln-dried wood, moisture below 18% measured on every delivery.",
    ctaButton: "Browse the catalogue",
  },
} as const;

export function blogLocale(locale: string): BlogLocale {
  return locale === "en" ? "en" : "fr";
}

export function formatBlogDate(date: Date, locale: BlogLocale): string {
  return date.toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Texte brut de l'article, pour le temps de lecture et les descriptions. */
export function articlePlainText(article: BlogArticle): string {
  const { intro, sections } = article.content;
  return stripMarks(
    [intro, ...sections.flatMap((section) => [section.heading, section.body, ...(section.list ?? [])])]
      .filter(Boolean)
      .join("\n\n"),
  );
}

/** Résumé affiché sur les cartes et en description : celui saisi, sinon le début du texte. */
export function articleSummary(article: BlogArticle): string {
  // Sur une seule ligne : une description de résultat de recherche ou une
  // carte n'a pas de paragraphes.
  return (stripMarks(article.content.excerpt) || articlePlainText(article))
    .replace(/\s+/g, " ")
    .trim();
}

/** Environ 200 mots par minute, jamais moins d'une minute. */
export function readingMinutes(article: BlogArticle): number {
  const words = articlePlainText(article).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

/**
 * Image de couverture. Les images Cloudinary et internes passent par
 * l'optimiseur de Next ; une URL d'un autre site, que l'optimiseur refuserait,
 * est servie telle quelle.
 */
export function BlogCover({
  src,
  alt,
  priority = false,
  sizes,
  className,
}: {
  src: string;
  alt: string;
  priority?: boolean;
  sizes: string;
  className?: string;
}) {
  const optimizable = src.startsWith("/") || src.startsWith("https://res.cloudinary.com/");
  return (
    <Image
      src={src}
      alt={alt}
      fill
      priority={priority}
      sizes={sizes}
      unoptimized={!optimizable}
      className={className ?? "object-cover"}
    />
  );
}

export function ArticleMeta({ article, locale }: { article: BlogArticle; locale: BlogLocale }) {
  const labels = BLOG_LABELS[locale];
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <CalendarDays className="h-3.5 w-3.5" aria-hidden />
        <time dateTime={article.publishedAt.toISOString().slice(0, 10)}>
          {formatBlogDate(article.publishedAt, locale)}
        </time>
      </span>
      <span className="flex items-center gap-1.5">
        <Clock className="h-3.5 w-3.5" aria-hidden />
        {labels.readingTime(readingMinutes(article))}
      </span>
    </p>
  );
}

/** Carte d'article dans la liste. Le titre porte le lien, la carte entière est cliquable. */
export function ArticleCard({
  article,
  locale,
  priority = false,
}: {
  article: BlogArticle;
  locale: BlogLocale;
  priority?: boolean;
}) {
  const labels = BLOG_LABELS[locale];
  const href = `/blog/${article.slug}`;

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-sm border border-border bg-white transition-shadow hover:shadow-md">
      {article.coverImage && (
        <div className="relative aspect-[16/9] overflow-hidden bg-muted">
          <BlogCover
            src={article.coverImage}
            alt={article.content.coverAlt}
            priority={priority}
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        </div>
      )}
      <div className="flex flex-1 flex-col gap-3 p-5">
        <ArticleMeta article={article} locale={locale} />
        <h2 className="text-lg leading-snug font-black text-foreground">
          <Link
            href={href}
            className="after:absolute after:inset-0 group-hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
          >
            {article.content.title}
          </Link>
        </h2>
        <p className="line-clamp-3 text-sm leading-relaxed text-foreground/75">
          {articleSummary(article)}
        </p>
        <span className="mt-auto flex items-center gap-1.5 text-sm font-bold text-primary" aria-hidden>
          {labels.readMore}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </article>
  );
}
