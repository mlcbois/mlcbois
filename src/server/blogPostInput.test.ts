import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { normalizeBlogPost, parseStoredBlogContent } from "@/server/blogPostInput";

function validInput(overrides: Record<string, unknown> = {}) {
  return {
    slug: "bien-choisir-son-bois",
    published: true,
    publishedAt: "2026-12-26",
    coverImage: "https://res.cloudinary.com/demo/image/upload/bois.jpg",
    fr: {
      title: "Bien choisir son bois",
      excerpt: "Hêtre, chêne ou frêne ?",
      coverAlt: "Bûches de hêtre",
      intro: "",
      sections: [{ heading: "Le hêtre", body: "Un bois **dense**.", list: [] }],
    },
    en: { title: "", excerpt: "", coverAlt: "", intro: "", sections: [] },
    ...overrides,
  };
}

describe("normalizeBlogPost", () => {
  it("accepte un article français seul et rend l'anglais nul", () => {
    const result = normalizeBlogPost(validInput());
    assert.ok(result.ok);
    assert.equal(result.post.en, null);
    assert.equal(result.post.fr.sections[0].heading, "Le hêtre");
  });

  it("garde l'anglais quand il est rempli", () => {
    const result = normalizeBlogPost(
      validInput({
        en: {
          title: "Choosing firewood",
          excerpt: "",
          coverAlt: "",
          intro: "Beech or oak?",
          sections: [],
        },
      }),
    );
    assert.ok(result.ok);
    assert.equal(result.post.en?.title, "Choosing firewood");
  });

  it("refuse un anglais commencé sans titre", () => {
    const result = normalizeBlogPost(
      validInput({ en: { title: "", excerpt: "", coverAlt: "", intro: "Draft", sections: [] } }),
    );
    assert.equal(result.ok, false);
  });

  it("exige un titre et un contenu en français", () => {
    assert.equal(normalizeBlogPost(validInput({ fr: { title: "", sections: [] } })).ok, false);
    assert.equal(
      normalizeBlogPost(validInput({ fr: { title: "Vide", intro: "", sections: [] } })).ok,
      false,
    );
  });

  it("refuse une adresse avec accents, espaces ou majuscules", () => {
    for (const slug of ["Bois", "bois de chauffage", "hêtre", "-bois", "bois--sec", ""]) {
      assert.equal(normalizeBlogPost(validInput({ slug })).ok, false, slug);
    }
  });

  it("refuse une image dont l'adresse n'est ni interne ni https", () => {
    for (const coverImage of ["javascript:alert(1)", "data:image/png;base64,AAA", "//evil.tld/x.jpg"]) {
      assert.equal(normalizeBlogPost(validInput({ coverImage })).ok, false, coverImage);
    }
    assert.ok(normalizeBlogPost(validInput({ coverImage: "" })).ok);
    assert.ok(normalizeBlogPost(validInput({ coverImage: "/images/bois/buche.jpg" })).ok);
  });

  it("refuse une date invalide", () => {
    assert.equal(normalizeBlogPost(validInput({ publishedAt: "2026-02-31" })).ok, false);
  });

  it("ne publie que sur un vrai booléen", () => {
    const result = normalizeBlogPost(validInput({ published: "true" }));
    assert.ok(result.ok);
    assert.equal(result.post.published, false);
  });
});

describe("parseStoredBlogContent", () => {
  it("rend null pour un JSON illisible ou absent", () => {
    assert.equal(parseStoredBlogContent(null), null);
    assert.equal(parseStoredBlogContent("{pas du json"), null);
  });

  it("relit un contenu enregistré", () => {
    const content = parseStoredBlogContent(
      JSON.stringify({ title: "T", excerpt: "", coverAlt: "", intro: "Texte", sections: [] }),
    );
    assert.equal(content?.title, "T");
  });
});
