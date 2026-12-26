import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Breadcrumb } from "@/components/Breadcrumb";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { ArticleCard, BLOG_LABELS, blogLocale } from "@/components/blog/BlogParts";
import { listPublishedArticles } from "@/server/blog";
import { alternatesFor, openGraphFor } from "@/lib/hreflang";
import type { Locale } from "@/i18n/routing";

type PageParams = Promise<{ locale: string }>;

export async function generateMetadata({ params }: { params: PageParams }): Promise<Metadata> {
  const { locale } = await params;
  const labels = BLOG_LABELS[blogLocale(locale)];
  const title = `${labels.heading} | MLC Bois`;
  const description = labels.lead;

  return {
    title,
    description,
    alternates: alternatesFor("/blog", locale as Locale),
    ...openGraphFor({ href: "/blog", locale: locale as Locale, title, description }),
  };
}

export default async function BlogPage({ params }: { params: PageParams }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const lang = blogLocale(locale);
  const labels = BLOG_LABELS[lang];
  const articles = await listPublishedArticles(lang);
  const crumbs = [{ label: labels.home, href: "/" }, { label: labels.blog }];

  return (
    <>
      <Header />
      <main className="flex-1">
        <div className="border-b border-border bg-white">
          <div className="mx-auto max-w-screen-xl px-3 py-3">
            <Breadcrumb items={crumbs} />
            <BreadcrumbJsonLd items={crumbs} />
          </div>
        </div>

        <div className="mx-auto max-w-screen-xl px-3 py-8">
          <header className="mb-8 max-w-2xl">
            <h1 className="text-2xl font-black text-foreground sm:text-3xl">{labels.heading}</h1>
            <p className="mt-2 text-sm leading-relaxed text-foreground/75">{labels.lead}</p>
          </header>

          {articles.length === 0 ? (
            <p className="rounded-sm border border-border bg-white p-8 text-center text-sm text-muted-foreground">
              {labels.empty}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {articles.map((article, index) => (
                <ArticleCard
                  key={article.slug}
                  article={article}
                  locale={lang}
                  priority={index < 3}
                />
              ))}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
