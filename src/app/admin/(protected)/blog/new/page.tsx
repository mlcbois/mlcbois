import Link from "next/link";
import { requireAdminSession } from "@/lib/dal";
import { BlogPostForm } from "@/components/admin/BlogPostForm";
import { emptyBlogContent } from "@/server/blogPostInput";

export default async function NewBlogPostPage() {
  await requireAdminSession();

  return (
    <div>
      <Link href="/admin/blog" className="text-sm font-semibold text-primary hover:underline">
        ← Retour aux articles
      </Link>
      <h1 className="mt-2 mb-6 text-2xl font-black text-foreground">Nouvel article</h1>

      <BlogPostForm
        initial={{
          slug: "",
          published: false,
          publishedAt: new Date().toISOString().slice(0, 10),
          coverImage: "",
          fr: { ...emptyBlogContent(), sections: [{ heading: "", body: "", list: [] }] },
          en: emptyBlogContent(),
        }}
      />
    </div>
  );
}
