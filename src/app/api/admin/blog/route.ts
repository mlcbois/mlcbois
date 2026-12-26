import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/adminApi";
import { normalizeBlogPost } from "@/server/blogPostInput";
import { createPost } from "@/server/blog";
import { revalidateBlog } from "@/server/blogRevalidate";

/**
 * Création d'un article.
 *
 *   POST /api/admin/blog   { post: BlogPostInput }   → { id }
 *
 * Le contenu est recontrôlé ici : le formulaire n'est qu'une commodité.
 */
export async function POST(request: Request) {
  const { session, unauthorized } = await requireAdminApi();
  if (unauthorized) return unauthorized;

  const body = (await request.json().catch(() => null)) as { post?: unknown } | null;
  const result = normalizeBlogPost(body?.post);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

  const saved = await createPost(result.post, session.email);
  if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: saved.status });

  revalidateBlog();
  return NextResponse.json({ success: true, id: saved.post.id }, { status: 201 });
}
