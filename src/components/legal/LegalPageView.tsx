import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Breadcrumb } from "@/components/Breadcrumb";
import { RichText } from "@/components/RichText";
import { findLegalPage } from "@/server/legalPages";
import { paragraphsOf, stripMarks } from "@/lib/richText";
import { alternatesFor, openGraphFor } from "@/lib/hreflang";
import { truncateForMeta } from "@/lib/metaDescription";
import type { Locale } from "@/i18n/routing";
import type { LegalPage, LegalSection, LegalSlug } from "@/content/legal/types";

function formatDate(iso: string, locale: string): string {
  return new Date(iso).toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

/** Métadonnées communes à toutes les pages légales, hreflang et Open Graph compris. */
/**
 * Titres d'onglet porteurs de mots-clés pour les pages d'information : le
 * titre affiché sur la page (« Livraison ») ne dit pas à un moteur de quoi il
 * s'agit. Une page absente garde « Titre de la page | MLC Bois ». Moins de
 * 60 caractères, au-delà Google tronque.
 */
const SEO_TITLES: Partial<Record<LegalSlug, Record<Locale, string>>> = {
  livraison: {
    fr: "Livraison de bois de chauffage à domicile | MLC Bois",
    en: "Firewood delivery to your door | MLC Bois",
  },
  faq: {
    fr: "FAQ bois de chauffage : stère, humidité, stockage | MLC Bois",
    en: "Firewood FAQ: stères, moisture, storage | MLC Bois",
  },
  "a-propos": {
    fr: "À propos de MLC Bois, bois de chauffage séché en séchoir",
    en: "About MLC Bois, kiln-dried firewood",
  },
  contact: {
    fr: "Contact et conseil en bois de chauffage | MLC Bois",
    en: "Contact and firewood advice | MLC Bois",
  },
  retours: {
    fr: "Retours et réclamations bois de chauffage | MLC Bois",
    en: "Firewood returns and complaints | MLC Bois",
  },
};

export async function buildLegalMetadata(slug: LegalSlug, locale: string): Promise<Metadata> {
  const page = await findLegalPage(slug, locale);
  if (!page) return {};

  const href = `/${slug}`;
  const loc = locale as Locale;
  const title = SEO_TITLES[slug]?.[loc] ?? `${page.title} | MLC Bois`;
  // La description est du texte nu : les marques de formatage n'ont rien à
  // faire dans un extrait de résultat de recherche. Sans `truncateForMeta`,
  // une page longue coupait en plein mot pile à 155 caractères — l'anglais
  // héritait en plus toujours du texte français faute de bloc dédié.
  const description = truncateForMeta(stripMarks(page.intro ?? page.sections[0]?.body ?? ""));

  return {
    title,
    description,
    alternates: alternatesFor(href, loc),
    ...openGraphFor({ href, locale: loc, title, description }),
  };
}

/** Puces d'une section : même rendu sur les pages légales et sur la FAQ. */
export function SectionList({ items }: { items: readonly string[] }) {
  return (
    <ul className="mt-2 space-y-1.5">
      {items.map((item, index) => (
        <li key={`${index}-${item.slice(0, 24)}`} className="flex gap-2 text-sm text-foreground/80">
          <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary" aria-hidden />
          <span>
            <RichText text={item} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Corps d'une section, découpé en paragraphes.
 * La clé porte l'index : deux paragraphes identiques dans une même page sont
 * rares mais parfaitement légitimes, et rien n'oblige un rédacteur à les éviter.
 */
export function SectionBody({ body }: { body: string }) {
  return (
    <>
      {paragraphsOf(body).map((paragraph, index) => (
        <p
          key={`${index}-${paragraph.slice(0, 24)}`}
          className="mb-3 text-sm leading-relaxed text-foreground/80 last:mb-0"
        >
          <RichText text={paragraph} />
        </p>
      ))}
    </>
  );
}

/**
 * Bloc de section.
 *
 * Aucun filet de séparation entre les sections : le texte doit se lire d'une
 * traite, comme un document suivi. C'est l'espacement qui marque la coupure,
 * et l'écart avant un titre reste nettement plus grand que celui qui le suit
 * pour que le titre appartienne visuellement au texte qu'il annonce.
 */
function SectionBlock({ section }: { section: LegalSection }) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-black text-foreground">{section.heading}</h2>
      <SectionBody body={section.body} />
      {section.list && section.list.length > 0 && <SectionList items={section.list} />}
    </section>
  );
}

/** Corps de page réutilisé par la boutique et par l'aperçu du back-office. */
export function LegalPageArticle({ page, locale }: { page: LegalPage; locale: string }) {
  return (
    <article className="mx-auto max-w-3xl px-3 py-8">
      <h1 className="mb-4 text-2xl font-black text-foreground sm:text-3xl">{page.title}</h1>

      {page.intro && (
        <div className="mb-8 rounded-sm border border-border bg-muted p-4">
          {paragraphsOf(page.intro).map((paragraph, index) => (
            <p
              key={`${index}-${paragraph.slice(0, 24)}`}
              className="mb-2 text-sm leading-relaxed text-foreground/80 last:mb-0"
            >
              <RichText text={paragraph} />
            </p>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-7">
        {page.sections.map((section, index) => (
          <SectionBlock key={`${index}-${section.heading}`} section={section} />
        ))}
      </div>

      <p className="mt-10 border-t border-border pt-4 text-xs text-muted-foreground">
        {locale === "en"
          ? `Last updated: ${formatDate(page.updatedAt, locale)}`
          : `Dernière mise à jour : ${formatDate(page.updatedAt, locale)}`}
      </p>
    </article>
  );
}

export async function LegalPageView({ slug, locale }: { slug: LegalSlug; locale: string }) {
  const page = await findLegalPage(slug, locale);
  if (!page) notFound();

  const home = locale === "en" ? "Home" : "Accueil";

  return (
    <>
      <Header />
      <main className="flex-1">
        <div className="border-b border-border bg-white">
          <div className="mx-auto max-w-screen-xl px-3 py-3">
            <Breadcrumb items={[{ label: home, href: "/" }, { label: page.title }]} />
          </div>
        </div>

        <LegalPageArticle page={page} locale={locale} />
      </main>
      <Footer />
    </>
  );
}
