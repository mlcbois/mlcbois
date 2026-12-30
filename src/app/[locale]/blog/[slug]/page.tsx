import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Breadcrumb } from "@/components/Breadcrumb";
import { RichText } from "@/components/RichText";
import { SectionBody, SectionList } from "@/components/legal/LegalPageView";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { BlogPostingJsonLd } from "@/components/seo/BlogPostingJsonLd";
import {
  ArticleMeta,
  BLOG_LABELS,
  BlogCover,
  articleSummary,
  blogLocale,
} from "@/components/blog/BlogParts";
import { Link } from "@/i18n/navigation";
import { findPublishedArticle, listPublishedArticles, type BlogArticle } from "@/server/blog";
import { BLOG_LOCALES } from "@/server/blogPostInput";
import { paragraphsOf } from "@/lib/richText";
import { localizedUrl, openGraphFor } from "@/lib/hreflang";
import { truncateForMeta } from "@/lib/metaDescription";
import type { Locale } from "@/i18n/routing";

type PageParams = Promise<{ locale: string; slug: string }>;

// Un article publié après le build est rendu à la première visite, puis gardé
// en cache jusqu'à la prochaine publication (revalidatePath côté administration).
export const dynamicParams = true;

/**
 * Adresse qui ne correspond à aucun article, prégénérée (en 404) quand aucun
 * article n'est publié. Une liste vide change le mode de rendu des adresses
 * inconnues : la page 404 est alors produite en génération statique, et le
 * layout racine, qui lit la langue dans les en-têtes, fait échouer le rendu
 * avec une erreur 500 au lieu d'une 404.
 */
const PLACEHOLDER_SLUG = "aucun-article";

export async function generateStaticParams() {
  const params: { locale: string; slug: string }[] = [];
  for (const locale of BLOG_LOCALES) {
    for (const article of await listPublishedArticles(locale)) {
      params.push({ locale, slug: article.slug });
    }
  }
  return params.length > 0 ? params : [{ locale: "fr", slug: PLACEHOLDER_SLUG }];
}

/**
 * Liens hreflang limités aux langues où l'article existe : annoncer une
 * version anglaise qui répond 404 serait pire que de ne rien annoncer.
 */
function alternatesForArticle(article: BlogArticle, locale: Locale): Metadata["alternates"] {
  const href = `/blog/${article.slug}`;
  const languages: Record<string, string> = {};
  for (const code of article.locales) languages[code] = localizedUrl(href, code);
  languages["x-default"] = localizedUrl(href, article.locales.includes("fr") ? "fr" : article.locales[0]);
  return { canonical: localizedUrl(href, locale), languages };
}

export async function generateMetadata({ params }: { params: PageParams }): Promise<Metadata> {
  const { locale, slug } = await params;
  const article = await findPublishedArticle(slug, blogLocale(locale));
  if (!article) return {};

  // Pas de suffixe quand le titre nomme déjà la marque : « … MLC Bois … | MLC
  // Bois » ferait doublon et allongerait le titre au-delà de ce qu'affiche Google.
  const title = /mlc[\s-]bois/i.test(article.content.title)
    ? article.content.title
    : `${article.content.title} | MLC Bois`;
  const description = truncateForMeta(articleSummary(article));

  return {
    title,
    description,
    alternates: alternatesForArticle(article, locale as Locale),
    ...openGraphFor({
      href: `/blog/${article.slug}`,
      locale: locale as Locale,
      title,
      description,
      image: article.coverImage || undefined,
      type: "article",
    }),
  };
}

export default async function BlogArticlePage({ params }: { params: PageParams }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);

  const lang = blogLocale(locale);
  const article = await findPublishedArticle(slug, lang);
  if (!article) notFound();

  const labels = BLOG_LABELS[lang];
  const { content } = article;
  const crumbs = [
    { label: labels.home, href: "/" },
    { label: labels.blog, href: "/blog" },
    { label: content.title },
  ];

  return (
    <>
      <BlogPostingJsonLd
        url={localizedUrl(`/blog/${article.slug}`, locale as Locale)}
        title={content.title}
        description={truncateForMeta(articleSummary(article), 300)}
        image={article.coverImage || undefined}
        datePublished={article.publishedAt}
        dateModified={article.updatedAt}
        locale={lang}
      />
      <Header />
      <main className="flex-1">
        <div className="border-b border-border bg-white">
          <div className="mx-auto max-w-screen-xl px-3 py-3">
            <Breadcrumb items={crumbs} />
            <BreadcrumbJsonLd items={crumbs} />
          </div>
        </div>

        <article className="mx-auto max-w-3xl px-3 py-8">
          <header className="mb-6">
            <h1 className="mb-3 text-2xl leading-tight font-black text-foreground sm:text-4xl">
              {content.title}
            </h1>
            <ArticleMeta article={article} locale={lang} />
          </header>

          {article.coverImage && (
            <div className="relative mb-8 aspect-[16/9] overflow-hidden rounded-sm bg-muted">
              <BlogCover
                src={article.coverImage}
                alt={content.coverAlt}
                priority
                sizes="(min-width: 768px) 768px, 100vw"
              />
            </div>
          )}

          {content.intro && (
            <div className="mb-8">
              {paragraphsOf(content.intro).map((paragraph, index) => (
                <p
                  key={`${index}-${paragraph.slice(0, 24)}`}
                  className="mb-3 text-base leading-relaxed font-medium text-foreground/90 last:mb-0"
                >
                  <RichText text={paragraph} />
                </p>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-8">
            {content.sections.map((section, index) => (
              <section key={`${index}-${section.heading}`}>
                <h2 className="mb-3 text-xl font-black text-foreground">{section.heading}</h2>
                <SectionBody body={section.body} />
                {section.list && section.list.length > 0 && <SectionList items={section.list} />}
              </section>
            ))}
          </div>

          <aside className="mt-12 rounded-sm border border-primary/30 bg-primary/5 p-6">
            <p className="text-lg font-black text-foreground">{labels.ctaTitle}</p>
            <p className="mt-1 text-sm text-foreground/75">{labels.ctaText}</p>
            <Link
              href="/bois-de-chauffage"
              className="mt-4 inline-flex rounded-sm bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground hover:brightness-110"
            >
              {labels.ctaButton}
            </Link>
          </aside>

          <Link
            href="/blog"
            className="mt-8 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            {labels.back}
          </Link>
        </article>
      </main>
      <Footer />
    </>
  );
}
