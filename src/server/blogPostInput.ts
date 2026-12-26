/**
 * Normalisation et contrôle d'un article de blog soumis par l'administration.
 *
 * Comme `legalPageInput.ts`, ce module ne connaît ni la base ni Next : il
 * transforme ce qu'envoie le navigateur en article valide, ou explique pourquoi
 * il refuse. Le contrôle est refait côté serveur même si le formulaire l'a déjà
 * fait.
 *
 * Le corps d'un article a la même forme qu'une page légale (chapeau, sections
 * titre / texte / puces) et passe par la même vérification : il s'édite avec le
 * même composant et s'affiche avec le même rendu, sans jamais stocker de HTML.
 */

import type { LegalSection } from "@/content/legal/types";
import { isSafeHref } from "@/lib/richText";
import {
  isIsoDate,
  normalizeSections,
  tidy,
  type LegalSectionInput,
} from "@/server/legalPageInput";

export const BLOG_LOCALES = ["fr", "en"] as const;
export type BlogLocale = (typeof BLOG_LOCALES)[number];

/** Contenu d'un article dans une langue, tel qu'il est stocké et affiché. */
export interface BlogPostContent {
  readonly title: string;
  /** Résumé : carte de la liste des articles et description pour les moteurs. */
  readonly excerpt: string;
  /** Texte alternatif de l'image de couverture. */
  readonly coverAlt: string;
  /** Chapeau, affiché en tête d'article. */
  readonly intro: string;
  readonly sections: readonly LegalSection[];
}

/** Article complet, prêt à être enregistré. */
export interface BlogPostData {
  readonly slug: string;
  readonly published: boolean;
  /** Date de publication affichée, au format AAAA-MM-JJ. */
  readonly publishedAt: string;
  readonly coverImage: string;
  readonly fr: BlogPostContent;
  /** Null : l'article n'existe qu'en français. */
  readonly en: BlogPostContent | null;
}

/** Ce que le formulaire envoie pour une langue, avant contrôle. */
export interface BlogPostContentInput {
  title: string;
  excerpt: string;
  coverAlt: string;
  intro: string;
  sections: LegalSectionInput[];
}

/** Ce que le formulaire envoie, avant contrôle. */
export interface BlogPostInput {
  slug: string;
  published: boolean;
  publishedAt: string;
  coverImage: string;
  fr: BlogPostContentInput;
  en: BlogPostContentInput;
}

export const BLOG_LIMITS = {
  slug: 120,
  title: 200,
  excerpt: 400,
  coverAlt: 200,
  intro: 8_000,
  coverImage: 1_000,
} as const;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type BlogNormalizeResult =
  | { readonly ok: true; readonly post: BlogPostData }
  | { readonly ok: false; readonly error: string };

type ContentResult =
  | { readonly ok: true; readonly content: BlogPostContent | null }
  | { readonly ok: false; readonly error: string };

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Contenu vide dans une langue : ce que reçoit le formulaire pour l'anglais absent. */
export function emptyBlogContent(): BlogPostContentInput {
  return { title: "", excerpt: "", coverAlt: "", intro: "", sections: [] };
}

/**
 * Contrôle le contenu d'une langue.
 * `required` vaut faux pour l'anglais : un contenu entièrement vide y signifie
 * « pas de version anglaise » et rend null au lieu d'une erreur.
 */
function normalizeContent(raw: unknown, label: string, required: boolean): ContentResult {
  const input = (raw && typeof raw === "object" ? raw : {}) as Partial<
    Record<keyof BlogPostContentInput, unknown>
  >;

  const title = tidy(asString(input.title));
  const excerpt = tidy(asString(input.excerpt));
  const coverAlt = tidy(asString(input.coverAlt));
  const intro = tidy(asString(input.intro));

  const sectionsResult = normalizeSections(input.sections);
  if (!sectionsResult.ok) return { ok: false, error: `${label} : ${sectionsResult.error}` };
  const { sections } = sectionsResult;

  const isEmpty = !title && !excerpt && !coverAlt && !intro && sections.length === 0;
  if (isEmpty && !required) return { ok: true, content: null };

  if (!title) return { ok: false, error: `${label} : le titre est obligatoire.` };
  if (title.length > BLOG_LIMITS.title) {
    return { ok: false, error: `${label} : le titre dépasse ${BLOG_LIMITS.title} caractères.` };
  }
  if (excerpt.length > BLOG_LIMITS.excerpt) {
    return { ok: false, error: `${label} : le résumé dépasse ${BLOG_LIMITS.excerpt} caractères.` };
  }
  if (coverAlt.length > BLOG_LIMITS.coverAlt) {
    return {
      ok: false,
      error: `${label} : la description de l'image dépasse ${BLOG_LIMITS.coverAlt} caractères.`,
    };
  }
  if (intro.length > BLOG_LIMITS.intro) {
    return { ok: false, error: `${label} : le chapeau dépasse ${BLOG_LIMITS.intro} caractères.` };
  }
  if (sections.length === 0 && !intro) {
    return { ok: false, error: `${label} : l'article est vide (ni chapeau ni section).` };
  }

  return { ok: true, content: { title, excerpt, coverAlt, intro, sections } };
}

/** Contrôle un article soumis et rend l'article prêt à être enregistré. */
export function normalizeBlogPost(raw: unknown): BlogNormalizeResult {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Contenu illisible." };
  }
  const input = raw as Partial<Record<keyof BlogPostInput, unknown>>;

  const slug = asString(input.slug).trim();
  if (!slug) return { ok: false, error: "L'adresse de l'article est obligatoire." };
  if (slug.length > BLOG_LIMITS.slug) {
    return { ok: false, error: `L'adresse dépasse ${BLOG_LIMITS.slug} caractères.` };
  }
  if (!SLUG_PATTERN.test(slug)) {
    return {
      ok: false,
      error:
        "L'adresse ne peut contenir que des lettres minuscules sans accent, des chiffres et des tirets.",
    };
  }

  const publishedAt = asString(input.publishedAt).trim();
  if (!isIsoDate(publishedAt)) {
    return { ok: false, error: "La date de publication doit être au format AAAA-MM-JJ." };
  }

  const coverImage = asString(input.coverImage).trim();
  if (coverImage.length > BLOG_LIMITS.coverImage) {
    return { ok: false, error: "L'adresse de l'image est trop longue." };
  }
  // Même règle que les liens du texte : chemin interne ou https, rien d'autre.
  if (coverImage && (!isSafeHref(coverImage) || /^(mailto|tel):/i.test(coverImage))) {
    return { ok: false, error: "L'adresse de l'image n'est pas valide." };
  }

  const fr = normalizeContent(input.fr, "Français", true);
  if (!fr.ok) return fr;
  const en = normalizeContent(input.en, "English", false);
  if (!en.ok) return en;

  return {
    ok: true,
    post: {
      slug,
      published: input.published === true,
      publishedAt,
      coverImage,
      // fr est obligatoire : normalizeContent ne rend null que si required est faux.
      fr: fr.content as BlogPostContent,
      en: en.content,
    },
  };
}

/** Convertit un contenu en valeurs de formulaire. */
export function toBlogContentInput(content: BlogPostContent | null): BlogPostContentInput {
  if (!content) return emptyBlogContent();
  return {
    title: content.title,
    excerpt: content.excerpt,
    coverAlt: content.coverAlt,
    intro: content.intro,
    sections: content.sections.map((section) => ({
      heading: section.heading,
      body: section.body,
      list: [...(section.list ?? [])],
    })),
  };
}

/**
 * Relit le contenu d'une langue stocké en base.
 * Un JSON illisible rend null plutôt que de faire tomber la page : l'article
 * est alors traité comme absent dans cette langue.
 */
export function parseStoredBlogContent(json: string | null): BlogPostContent | null {
  if (!json) return null;
  try {
    const result = normalizeContent(JSON.parse(json), "", false);
    return result.ok ? result.content : null;
  } catch {
    return null;
  }
}
