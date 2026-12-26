import Link from "next/link";
import { Newspaper, Pencil, Plus } from "lucide-react";
import { requireAdminSession } from "@/lib/dal";
import { listAdminPosts } from "@/server/blog";

/**
 * Liste des articles du blog, publiés comme brouillons, du plus récent au plus
 * ancien.
 */

function formatDate(date: Date): string {
  return date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default async function AdminBlogPage() {
  await requireAdminSession();
  const posts = await listAdminPosts();
  const publishedCount = posts.filter((post) => post.published).length;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start gap-3">
        <Newspaper className="mt-1 h-6 w-6 shrink-0 text-primary" />
        <div className="flex-1">
          <h1 className="text-2xl font-black text-foreground">Blog</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Articles publiés sous <span className="font-mono">/blog</span>, accessible depuis le
            pied de page. {publishedCount} publié(s), {posts.length - publishedCount} brouillon(s).
          </p>
        </div>
        <Link
          href="/admin/blog/new"
          className="flex items-center gap-2 rounded-sm bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:brightness-110"
        >
          <Plus className="h-4 w-4" />
          Nouvel article
        </Link>
      </div>

      {posts.length === 0 ? (
        <div className="rounded-sm border border-dashed border-border bg-white p-10 text-center">
          <p className="text-sm text-muted-foreground">Aucun article pour le moment.</p>
          <Link
            href="/admin/blog/new"
            className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
          >
            <Plus className="h-4 w-4" />
            Écrire le premier article
          </Link>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-sm border border-border bg-white">
          <table className="w-full min-w-160 text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/60 text-left">
                <th className="px-4 py-3 font-black text-foreground">Article</th>
                <th className="px-4 py-3 font-black text-foreground">État</th>
                <th className="px-4 py-3 font-black text-foreground">Langues</th>
                <th className="px-4 py-3 font-black text-foreground">Date</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {posts.map((post) => (
                <tr key={post.id} className="border-b border-border last:border-0 hover:bg-muted/40">
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/blog/${post.id}`}
                      className="font-bold text-foreground hover:text-primary"
                    >
                      {post.fr?.title ?? <span className="italic">Sans titre</span>}
                    </Link>
                    <span className="mt-0.5 block font-mono text-xs text-muted-foreground">
                      /blog/{post.slug}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        post.published
                          ? "rounded-sm bg-primary/15 px-2 py-1 text-[11px] font-black text-primary"
                          : "rounded-sm bg-muted px-2 py-1 text-[11px] font-bold text-muted-foreground"
                      }
                    >
                      {post.published ? "Publié" : "Brouillon"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-muted-foreground">
                    {post.en ? "FR · EN" : "FR"}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {formatDate(post.publishedAt)}
                    <span className="mt-0.5 block truncate" title={post.updatedBy}>
                      modifié par {post.updatedBy}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/admin/blog/${post.id}`}
                      className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Modifier
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
