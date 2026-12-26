"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ExternalLink, Plus, Trash2 } from "lucide-react";
import { ImageUploadField } from "@/components/admin/ImageUploadField";
import { RichTextField } from "@/components/admin/RichTextField";
import { SectionCard } from "@/components/admin/LegalPageForm";
import { cn } from "@/lib/utils";
import { slugify } from "@/lib/slugify";
import type { LegalSectionInput } from "@/server/legalPageInput";
import type {
  BlogLocale,
  BlogPostContentInput,
  BlogPostInput,
} from "@/server/blogPostInput";

/**
 * Rédaction d'un article de blog, en français et (facultativement) en anglais.
 *
 * Le corps se compose comme une page légale : un chapeau puis des sections
 * titre / texte / puces, avec le même champ de mise en forme. Les titres de
 * section deviennent des <h2> sur le site : c'est ce découpage que lisent les
 * moteurs de recherche et les assistants IA pour extraire une réponse.
 *
 * Le français est obligatoire. L'anglais laissé vide signifie « pas de version
 * anglaise » : l'article n'apparaît alors pas sous /en/blog.
 */

const LOCALES: readonly BlogLocale[] = ["fr", "en"];
const LOCALE_LABELS: Record<BlogLocale, string> = { fr: "Français", en: "English" };

interface BlogPostFormProps {
  /** Absent pour un nouvel article. */
  id?: string;
  initial: BlogPostInput;
}

function emptySection(): LegalSectionInput {
  return { heading: "", body: "", list: [] };
}

function isSame(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function hasContent(content: BlogPostContentInput): boolean {
  return Boolean(content.title.trim() || content.intro.trim() || content.sections.length > 0);
}

export function BlogPostForm({ id, initial }: BlogPostFormProps) {
  const router = useRouter();

  const [post, setPost] = useState<BlogPostInput>(initial);
  const [saved, setSaved] = useState<BlogPostInput>(initial);
  const [locale, setLocale] = useState<BlogLocale>("fr");
  // Tant que l'adresse n'a pas été touchée à la main sur un nouvel article,
  // elle suit le titre français.
  const [slugTouched, setSlugTouched] = useState(Boolean(id));
  const [openSections, setOpenSections] = useState<Set<number>>(new Set([0]));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const content = post[locale];
  const isDirty = !isSame(post, saved);
  const publicPath = `${locale === "en" ? "/en" : ""}/blog/${saved.slug}`;

  function updatePost(changes: Partial<BlogPostInput>) {
    setPost((current) => ({ ...current, ...changes }));
    setNotice(null);
  }

  function updateContent(changes: Partial<BlogPostContentInput>) {
    setPost((current) => {
      const next = { ...current, [locale]: { ...current[locale], ...changes } };
      if (locale === "fr" && changes.title !== undefined && !slugTouched) {
        next.slug = slugify(changes.title).slice(0, 120);
      }
      return next;
    });
    setNotice(null);
  }

  function updateSection(index: number, changes: Partial<LegalSectionInput>) {
    updateContent({
      sections: content.sections.map((section, position) =>
        position === index ? { ...section, ...changes } : section,
      ),
    });
  }

  function moveSection(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= content.sections.length) return;
    const sections = [...content.sections];
    [sections[index], sections[target]] = [sections[target], sections[index]];
    updateContent({ sections });
    setOpenSections(new Set());
  }

  function removeSection(index: number) {
    const heading = content.sections[index].heading || `section ${index + 1}`;
    if (!window.confirm(`Supprimer la section « ${heading} » ?`)) return;
    updateContent({ sections: content.sections.filter((_, position) => position !== index) });
    setOpenSections(new Set());
  }

  function addSection() {
    updateContent({ sections: [...content.sections, emptySection()] });
    setOpenSections(new Set([content.sections.length]));
  }

  function toggleSection(index: number) {
    setOpenSections((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  function switchLocale(code: BlogLocale) {
    setLocale(code);
    setOpenSections(new Set(post[code].sections.length === 0 ? [] : [0]));
  }

  /** Enregistre l'article ; `published` force l'état de publication. */
  async function save(published: boolean) {
    setError(null);
    setNotice(null);
    setPending(true);

    const payload: BlogPostInput = { ...post, published };
    const response = await fetch(id ? `/api/admin/blog/${id}` : "/api/admin/blog", {
      method: id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ post: payload }),
    });
    const data = (await response.json().catch(() => null)) as
      | { id?: string; error?: string }
      | null;
    setPending(false);

    if (!response.ok) {
      setError(data?.error ?? "Échec de l'enregistrement.");
      // L'erreur la plus fréquente porte sur l'anglais commencé puis abandonné :
      // on montre la langue concernée.
      if (data?.error?.startsWith("English")) setLocale("en");
      if (data?.error?.startsWith("Français")) setLocale("fr");
      return;
    }

    setPost(payload);
    setSaved(payload);

    if (!id && data?.id) {
      router.replace(`/admin/blog/${data.id}`);
      return;
    }

    setNotice(
      published
        ? "Article publié. Il est visible sur le site."
        : "Enregistré comme brouillon. L'article n'est pas visible sur le site.",
    );
    router.refresh();
  }

  async function handleDelete() {
    if (!id) return;
    const title = saved.fr.title || "cet article";
    if (!window.confirm(`Supprimer définitivement « ${title} » ?`)) return;

    setPending(true);
    const response = await fetch(`/api/admin/blog/${id}`, { method: "DELETE" });
    setPending(false);
    if (!response.ok) {
      setError("Échec de la suppression.");
      return;
    }
    router.push("/admin/blog");
    router.refresh();
  }

  return (
    <div className="max-w-3xl">
      {/* Réglages communs aux deux langues */}
      <div className="mb-6 rounded-sm border border-border bg-white p-5">
        <label className="mb-4 block text-sm">
          <span className="mb-1 block font-semibold text-foreground">Adresse de l&apos;article</span>
          <span className="flex items-center rounded-sm border border-border focus-within:border-primary">
            <span className="border-r border-border bg-muted px-3 py-2 text-xs text-muted-foreground">
              /blog/
            </span>
            <input
              type="text"
              value={post.slug}
              onChange={(event) => {
                setSlugTouched(true);
                updatePost({ slug: event.target.value });
              }}
              onBlur={() => updatePost({ slug: slugify(post.slug) })}
              className="min-w-0 flex-1 px-3 py-2 font-mono text-sm outline-none"
              placeholder="bien-choisir-son-bois-de-chauffage"
            />
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">
            Générée depuis le titre français. Évitez de la changer une fois l&apos;article publié :
            les liens déjà partagés ne fonctionneraient plus.
          </span>
        </label>

        <label className="mb-4 block text-sm">
          <span className="mb-1 block font-semibold text-foreground">Date de publication</span>
          <input
            type="date"
            value={post.publishedAt}
            onChange={(event) => updatePost({ publishedAt: event.target.value })}
            className="rounded-sm border border-border px-3 py-2 text-sm outline-none focus:border-primary"
          />
          <span className="mt-1 block text-xs text-muted-foreground">
            Affichée sur l&apos;article ; les articles sont classés du plus récent au plus ancien.
          </span>
        </label>

        <ImageUploadField
          value={post.coverImage}
          onChange={(coverImage) => updatePost({ coverImage })}
          label="Image de couverture"
          hint="Format paysage conseillé (1600 × 900). Laissez vide pour un article sans image."
        />
      </div>

      {/* Onglets de langue */}
      <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-border">
        {LOCALES.map((code) => {
          const active = code === locale;
          return (
            <button
              key={code}
              type="button"
              onClick={() => switchLocale(code)}
              className={cn(
                "-mb-px flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-bold transition-colors",
                active
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {LOCALE_LABELS[code]}
              {code === "en" && !hasContent(post.en) && (
                <span className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                  facultatif
                </span>
              )}
            </button>
          );
        })}

        {id && saved.published && hasContent(saved[locale]) && (
          <a
            href={publicPath}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto flex items-center gap-1 py-2 text-xs font-semibold text-primary hover:underline"
          >
            Voir l&apos;article en ligne
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>

      {locale === "en" && (
        <p className="mb-3 text-xs text-muted-foreground">
          Laissez cet onglet vide si l&apos;article n&apos;existe qu&apos;en français : il
          n&apos;apparaîtra pas sur la version anglaise du site.
        </p>
      )}

      <div className="rounded-sm border border-border bg-white p-5">
        <RichTextField
          label="Titre"
          value={content.title}
          onChange={(title) => updateContent({ title })}
          singleLine
          required={locale === "fr"}
          hint="Titre principal de l'article (H1) et titre de l'onglet. Formulez-le comme la question que se pose le lecteur."
        />

        <label className="mb-4 block text-sm">
          <span className="mb-1 block font-semibold text-foreground">Résumé</span>
          <textarea
            value={content.excerpt}
            onChange={(event) => updateContent({ excerpt: event.target.value })}
            rows={3}
            maxLength={400}
            className="w-full rounded-sm border border-border px-3 py-2 text-sm outline-none focus:border-primary"
          />
          <span className="mt-1 block text-xs text-muted-foreground">
            Affiché sur la liste des articles et dans les résultats Google (environ 155 caractères
            visibles). Laissé vide, le début de l&apos;article sert de résumé.
          </span>
        </label>

        <label className="mb-4 block text-sm">
          <span className="mb-1 block font-semibold text-foreground">
            Description de l&apos;image
          </span>
          <input
            type="text"
            value={content.coverAlt}
            onChange={(event) => updateContent({ coverAlt: event.target.value })}
            maxLength={200}
            className="w-full rounded-sm border border-border px-3 py-2 text-sm outline-none focus:border-primary"
            placeholder="Bûches de hêtre fendues rangées sur palette"
          />
          <span className="mt-1 block text-xs text-muted-foreground">
            Lue par les lecteurs d&apos;écran et par Google Images. Décrivez ce que montre la photo.
          </span>
        </label>

        <RichTextField
          label="Chapeau"
          value={content.intro}
          onChange={(intro) => updateContent({ intro })}
          rows={4}
          hint="Introduction en tête d'article. Donnez la réponse courte dès ici : c'est ce que citent Google et les assistants IA."
        />

        {/* Sections */}
        <div className="mb-3 flex items-center justify-between border-t border-border pt-5">
          <h2 className="text-sm font-black text-foreground">
            Sections
            <span className="ml-2 font-semibold text-muted-foreground">
              ({content.sections.length})
            </span>
          </h2>
          {content.sections.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setOpenSections((current) =>
                  current.size === content.sections.length
                    ? new Set()
                    : new Set(content.sections.map((_, index) => index)),
                )
              }
              className="text-xs font-semibold text-primary hover:underline"
            >
              {openSections.size === content.sections.length ? "Tout replier" : "Tout déplier"}
            </button>
          )}
        </div>

        <div className="flex flex-col gap-2">
          {content.sections.map((section, index) => (
            <SectionCard
              key={index}
              index={index}
              total={content.sections.length}
              section={section}
              open={openSections.has(index)}
              onToggle={() => toggleSection(index)}
              onChange={(changes) => updateSection(index, changes)}
              onMove={(direction) => moveSection(index, direction)}
              onRemove={() => removeSection(index)}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={addSection}
          className="mt-3 flex items-center gap-2 rounded-sm border border-dashed border-border px-3 py-2 text-sm font-semibold text-foreground/70 transition-colors hover:border-primary hover:text-primary"
        >
          <Plus className="h-4 w-4" />
          Ajouter une section
        </button>
        <p className="mt-2 text-xs text-muted-foreground">
          Chaque section a un intertitre (H2) : une idée, une question ou une étape par section.
        </p>
      </div>

      {/* Barre d'actions */}
      <div className="sticky bottom-0 mt-4 flex flex-wrap items-center gap-3 border-t border-border bg-muted/95 px-1 py-3 backdrop-blur">
        <button
          type="button"
          onClick={() => save(true)}
          disabled={pending || (saved.published && !isDirty && Boolean(id))}
          className="rounded-sm bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground hover:brightness-110 disabled:opacity-50"
        >
          {pending
            ? "Enregistrement…"
            : saved.published && id
              ? isDirty
                ? "Publier les modifications"
                : "Publié"
              : "Publier"}
        </button>

        <button
          type="button"
          onClick={() => save(false)}
          disabled={pending || (!saved.published && !isDirty && Boolean(id))}
          className="rounded-sm border border-border bg-white px-4 py-2.5 text-sm font-semibold text-foreground/80 hover:border-primary hover:text-primary disabled:opacity-50"
        >
          {saved.published && id ? "Repasser en brouillon" : "Enregistrer le brouillon"}
        </button>

        {id && (
          <button
            type="button"
            onClick={handleDelete}
            disabled={pending}
            className="ml-auto flex items-center gap-2 rounded-sm px-3 py-2.5 text-sm font-semibold text-foreground/60 hover:text-destructive disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
            Supprimer
          </button>
        )}

        {isDirty && (
          <span className="w-full text-xs font-semibold text-muted-foreground">
            Modifications non enregistrées.
          </span>
        )}
        {error && <p className="w-full text-sm font-semibold text-destructive">{error}</p>}
        {notice && <p className="w-full text-sm font-semibold text-primary">{notice}</p>}
      </div>

      <p className="mt-4 text-xs text-muted-foreground">
        <Link href="/admin/blog" className="font-semibold text-primary hover:underline">
          ← Retour aux articles
        </Link>
      </p>
    </div>
  );
}
