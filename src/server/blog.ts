/**
 * Articles du blog : lecture pour la boutique, lecture et écriture pour
 * l'administration.
 *
 * La boutique ne voit que les articles publiés, et seulement dans les langues
 * où ils existent : un article sans version anglaise est absent de /en/blog et
 * son adresse anglaise répond 404.
 */

import { cache } from "react";
import { prisma } from "@/server/prisma";
import {
  parseStoredBlogContent,
  type BlogLocale,
  type BlogPostContent,
  type BlogPostData,
} from "@/server/blogPostInput";

/** Article tel que l'affiche la boutique, dans une langue. */
export interface BlogArticle {
  readonly slug: string;
  readonly publishedAt: Date;
  readonly updatedAt: Date;
  readonly coverImage: string;
  readonly content: BlogPostContent;
  /** Langues dans lesquelles l'article existe, pour les liens hreflang. */
  readonly locales: readonly BlogLocale[];
}

/** Article tel que le liste et l'édite l'administration. */
export interface BlogAdminPost {
  readonly id: string;
  readonly slug: string;
  readonly published: boolean;
  readonly publishedAt: Date;
  readonly coverImage: string;
  readonly fr: BlogPostContent | null;
  readonly en: BlogPostContent | null;
  readonly updatedAt: Date;
  readonly updatedBy: string;
}

interface BlogRow {
  id: string;
  slug: string;
  published: boolean;
  publishedAt: Date;
  coverImage: string;
  fr: string;
  en: string | null;
  updatedAt: Date;
  updatedBy: string;
}

function toAdminPost(row: BlogRow): BlogAdminPost {
  return {
    id: row.id,
    slug: row.slug,
    published: row.published,
    publishedAt: row.publishedAt,
    coverImage: row.coverImage,
    fr: parseStoredBlogContent(row.fr),
    en: parseStoredBlogContent(row.en),
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
}

/** Article publié dans une langue, ou null s'il n'y existe pas. */
function toArticle(row: BlogRow, locale: BlogLocale): BlogArticle | null {
  const fr = parseStoredBlogContent(row.fr);
  const en = parseStoredBlogContent(row.en);
  const content = locale === "en" ? en : fr;
  if (!content) return null;

  const locales: BlogLocale[] = [];
  if (fr) locales.push("fr");
  if (en) locales.push("en");

  return {
    slug: row.slug,
    publishedAt: row.publishedAt,
    updatedAt: row.updatedAt,
    coverImage: row.coverImage,
    content,
    locales,
  };
}

/** Lignes publiées, de la plus récente à la plus ancienne. */
const loadPublishedRows = cache(async (): Promise<BlogRow[]> => {
  try {
    return await prisma.blogPost.findMany({
      where: { published: true },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    });
  } catch (error) {
    // Base injoignable : la liste s'affiche vide plutôt que de faire tomber la page.
    console.error("[blog] lecture des articles impossible", error);
    return [];
  }
});

/** Articles publiés dans une langue, du plus récent au plus ancien. */
export async function listPublishedArticles(locale: BlogLocale): Promise<BlogArticle[]> {
  const rows = await loadPublishedRows();
  return rows.map((row) => toArticle(row, locale)).filter((article) => article !== null);
}

/** Un article publié dans une langue, ou null. */
export async function findPublishedArticle(
  slug: string,
  locale: BlogLocale,
): Promise<BlogArticle | null> {
  const rows = await loadPublishedRows();
  const row = rows.find((candidate) => candidate.slug === slug);
  return row ? toArticle(row, locale) : null;
}

// ---- Administration ----

export async function listAdminPosts(): Promise<BlogAdminPost[]> {
  const rows = await prisma.blogPost.findMany({
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
  });
  return rows.map(toAdminPost);
}

export async function getAdminPost(id: string): Promise<BlogAdminPost | null> {
  const row = await prisma.blogPost.findUnique({ where: { id } });
  return row ? toAdminPost(row) : null;
}

/** Vrai pour une violation d'unicité renvoyée par Prisma (code P2002). */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "P2002"
  );
}

export type BlogSaveResult =
  | { readonly ok: true; readonly post: BlogAdminPost; readonly previousSlug: string | null }
  | { readonly ok: false; readonly error: string; readonly status: number };

function columnsFor(post: BlogPostData, email: string) {
  return {
    slug: post.slug,
    published: post.published,
    // Midi UTC : la date reste la même quel que soit le fuseau d'affichage.
    publishedAt: new Date(`${post.publishedAt}T12:00:00Z`),
    coverImage: post.coverImage,
    fr: JSON.stringify(post.fr),
    en: post.en ? JSON.stringify(post.en) : null,
    updatedBy: email,
  };
}

const SLUG_TAKEN = "Un autre article utilise déjà cette adresse.";

export async function createPost(post: BlogPostData, email: string): Promise<BlogSaveResult> {
  try {
    const row = await prisma.blogPost.create({ data: columnsFor(post, email) });
    return { ok: true, post: toAdminPost(row), previousSlug: null };
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: SLUG_TAKEN, status: 409 };
    throw error;
  }
}

/**
 * Met à jour un article. `previousSlug` permet à l'appelant de rafraîchir aussi
 * l'ancienne adresse quand elle a changé.
 */
export async function updatePost(
  id: string,
  post: BlogPostData,
  email: string,
): Promise<BlogSaveResult> {
  const existing = await prisma.blogPost.findUnique({ where: { id }, select: { slug: true } });
  if (!existing) return { ok: false, error: "Cet article n'existe plus.", status: 404 };

  try {
    const row = await prisma.blogPost.update({ where: { id }, data: columnsFor(post, email) });
    return { ok: true, post: toAdminPost(row), previousSlug: existing.slug };
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: SLUG_TAKEN, status: 409 };
    throw error;
  }
}

/** Supprime un article ; rend son adresse, ou null s'il n'existait pas. */
export async function deletePost(id: string): Promise<string | null> {
  const existing = await prisma.blogPost.findUnique({ where: { id }, select: { slug: true } });
  if (!existing) return null;
  await prisma.blogPost.delete({ where: { id } });
  return existing.slug;
}
