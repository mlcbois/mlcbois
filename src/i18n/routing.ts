import { defineRouting } from "next-intl/routing";

// Le français reste à la racine (/), l'anglais vit sous /en :
// la boutique s'adresse au marché français, c'est donc le français qui porte
// les URL courtes et le référencement.
export const routing = defineRouting({
  locales: ["fr", "en"],
  defaultLocale: "fr",
  localePrefix: "as-needed",
  // Pas de redirection d'après la langue du navigateur : « / » sert toujours
  // le français. Sinon un robot d'indexation anglophone serait renvoyé vers /en
  // et la version française, celle qui porte le référencement, ne serait plus
  // explorée. Le changement de langue reste un choix explicite du visiteur.
  localeDetection: false,
  // Adresses anglaises traduites (référencement de la version /en). La clé est
  // le chemin interne, c'est-à-dire le dossier de src/app/[locale] ; next-intl
  // réécrit /en/delivery vers /en/livraison et redirige l'ancienne adresse
  // anglaise en français (/en/livraison) vers la nouvelle.
  //
  // Un chemin absent de cette table garde la même adresse dans les deux langues.
  // C'est voulu pour le tunnel d'achat et l'espace client (/panier, /commande,
  // /confirmation, /compte) : exclus de l'indexation, et leurs liens figurent
  // dans des e-mails déjà envoyés. Les noms de produits restent en français.
  //
  // Les rayons du catalogue viennent de la base : un nouveau rayon garde son
  // adresse française en anglais tant qu'il n'est pas ajouté ici.
  pathnames: {
    "/": "/",
    "/a-propos": { fr: "/a-propos", en: "/about" },
    "/cgv": { fr: "/cgv", en: "/terms" },
    "/confidentialite": { fr: "/confidentialite", en: "/privacy" },
    "/livraison": { fr: "/livraison", en: "/delivery" },
    "/mentions-legales": { fr: "/mentions-legales", en: "/legal-notice" },
    "/moyens-de-paiement": { fr: "/moyens-de-paiement", en: "/payment-methods" },
    "/retours": { fr: "/retours", en: "/returns" },
    "/retractation": { fr: "/retractation", en: "/withdrawal" },
    "/recherche": { fr: "/recherche", en: "/search" },
    "/favoris": { fr: "/favoris", en: "/wishlist" },
    "/vus-recemment": { fr: "/vus-recemment", en: "/recently-viewed" },
    "/bois-de-chauffage": { fr: "/bois-de-chauffage", en: "/firewood" },
    "/bois-de-chauffage/vrac": { fr: "/bois-de-chauffage/vrac", en: "/firewood/loose" },
    "/bois-de-chauffage/vrac/[product]": {
      fr: "/bois-de-chauffage/vrac/[product]",
      en: "/firewood/loose/[product]",
    },
    "/bois-de-chauffage/palette": { fr: "/bois-de-chauffage/palette", en: "/firewood/pallets" },
    "/bois-de-chauffage/palette/[product]": {
      fr: "/bois-de-chauffage/palette/[product]",
      en: "/firewood/pallets/[product]",
    },
    "/bois-de-chauffage/granules": { fr: "/bois-de-chauffage/granules", en: "/firewood/pellets" },
    "/bois-de-chauffage/granules/[product]": {
      fr: "/bois-de-chauffage/granules/[product]",
      en: "/firewood/pellets/[product]",
    },
    "/bois-de-chauffage/bois-compresse": {
      fr: "/bois-de-chauffage/bois-compresse",
      en: "/firewood/compressed-logs",
    },
    "/bois-de-chauffage/bois-compresse/[product]": {
      fr: "/bois-de-chauffage/bois-compresse/[product]",
      en: "/firewood/compressed-logs/[product]",
    },
  },
});

export type Locale = (typeof routing.locales)[number];

export const LOCALE_LABELS: Record<Locale, string> = {
  fr: "Français",
  en: "English",
};
