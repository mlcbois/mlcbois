import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminSession } from "@/lib/dal";
import { BlogPostForm } from "@/components/admin/BlogPostForm";
import { getAdminPost } from "@/server/blog";
import { toBlogContentInput } from "@/server/blogPostInput";

export default async function EditBlogPostPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminSession();

  const { id } = await params;
  const post = await getAdminPost(id);
  if (!post) notFound();

  return (
    <div>
      <Link href="/admin/blog" className="text-sm font-semibold text-primary hover:underline">
        ← Retour aux articles
      </Link>
      <h1 className="mt-2 text-2xl font-black text-foreground">
        {post.fr?.title ?? "Article sans titre"}
      </h1>
      <p className="mb-6 text-sm text-muted-foreground">
        Dernier enregistrement le{" "}
        {post.updatedAt.toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" })} par{" "}
        {post.updatedBy}.
      </p>

      <BlogPostForm
        // Remonter le formulaire si l'article change sous lui (autre onglet).
        key={post.updatedAt.toISOString()}
        id={post.id}
        initial={{
          slug: post.slug,
          published: post.published,
          publishedAt: post.publishedAt.toISOString().slice(0, 10),
          coverImage: post.coverImage,
          fr: toBlogContentInput(post.fr),
          en: toBlogContentInput(post.en),
        }}
      />
    </div>
  );
}
