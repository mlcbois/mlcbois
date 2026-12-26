import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/adminApi";
import { normalizeBlogPost } from "@/server/blogPostInput";
import { deletePost, updatePost } from "@/server/blog";
import { revalidateBlog } from "@/server/blogRevalidate";

/**
 * Modification et suppression d'un article.
 *
 *   PUT    /api/admin/blog/<id>   { post: BlogPostInput }
 *   DELETE /api/admin/blog/<id>
 */

type Params = Promise<{ id: string }>;

export async function PUT(request: Request, { params }: { params: Params }) {
  const { session, unauthorized } = await requireAdminApi();
  if (unauthorized) return unauthorized;

  const { id } = await params;
  const body = (await request.json().catch(() => null)) as { post?: unknown } | null;
  const result = normalizeBlogPost(body?.post);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

  const saved = await updatePost(id, result.post, session.email);
  if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: saved.status });

  revalidateBlog();
  return NextResponse.json({ success: true, id: saved.post.id });
}

export async function DELETE(_request: Request, { params }: { params: Params }) {
  const { unauthorized } = await requireAdminApi();
  if (unauthorized) return unauthorized;

  const { id } = await params;
  const slug = await deletePost(id);
  if (!slug) return NextResponse.json({ error: "Cet article n'existe plus." }, { status: 404 });

  revalidateBlog();
  return NextResponse.json({ success: true });
}
