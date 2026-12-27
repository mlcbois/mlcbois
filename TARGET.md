# Target Website

## Design Reference
https://www.alternate.de/ (layout, color language, product-card pattern)

Historique : le projet est parti d'un clone de quelle.de, a été transformé en boutique
d'électroménager en s'inspirant d'alternate.de, puis **repositionné en boutique française
de bois de chauffage**. Le socle technique et les composants sont conservés ; la langue,
le droit applicable, la marque et le catalogue ont changé.

## Brand
- Name: **MLC Bois**
- Domain: **mlc-bois.com** (hébergé chez O2switch ; `www.mlc-bois.com` redirige en 301
  vers `mlc-bois.com`). L'ancien domaine mlc-bois.fr ne résout plus.
- Contact: contact@mlc-bois.com

## Langues
- **Français** à la racine (`/`) — langue de référence, celle qui engage la société
- **Anglais** sous `/en` — traduction intégrale
- L'allemand a été entièrement retiré du projet (messages, pages légales, e-mails,
  slugs d'URL, facture, flux Merchant)

## Scope

### Fidelity Level
- [x] **Structural** — schémas de mise en page et de composants empruntés à alternate.de,
      style et contenu propres, palette dérivée mais non identique

### In Scope
- Vitrine bois de chauffage : hero, réassurance, catalogue, échelle d'humidité,
  comparatif des essences, déroulé de livraison, avis clients, FAQ
- Tunnel d'achat conforme au droit français de la vente à distance
- Espace client, back-office, flux Google Merchant
- Responsive

### Catalogue
- Un seul groupe, **Bois de chauffage** (`/bois-de-chauffage`), avec quatre rayons
  déclarés dans `src/data/categoryNav.ts` : vrac, palette, granulés, bois compressé.
- Le rayon **Poêles** (`/equipement/poele-a-bois`) a été retiré faute de produits ;
  la marche à suivre pour le rétablir est en commentaire dans `categoryNav.ts`.
- Granulés : chaque fiche affiche, dans ses sources, la certification DINplus ou
  ENplus vérifiée au registre officiel. Aucune certification générale n'est
  revendiquée pour l'ensemble du rayon.

### Cookies
- Bandeau de consentement en place (`CookieConsentBanner`) : le chat Smartsupp ne
  dépose son cookie qu'après accord explicite.

## Paramètres métier retenus
- **TVA 10 %** — bois de chauffage à usage domestique, art. 278 bis du CGI
  (à confirmer par le comptable)
- **Pays livrés** : France métropolitaine et certaines villes de Belgique
  (`COUNTRY_CODES = ["BE", "FR"]` dans `src/lib/countries.ts`) ; pour la Belgique,
  la desserte est confirmée avant préparation.
- **Livraison par nos propres moyens** dans toutes les zones, déchargement compris :
  A Paris et petite couronne · B grande couronne, Oise, Eure-et-Loir · C reste de la
  France. Délais et tarifs : `SHIPPING_METHODS` dans `src/lib/cart.ts` (standard
  offerte, 3 à 5 jours ouvrés ; express 60 €, 1 à 2 jours ouvrés).
- **Paiement** : virement bancaire préalable (les autres moyens se activent dans
  `/admin/payments`).
- **Unité de prix** : le **stère** ; 1 stère ≈ 1,4 MAP en vrac ; 1 MAP ≈ 0,7 stère
  ≈ 0,4 m³ réel.
- **Délais en jours ouvrés** (ni samedi, ni dimanche, ni jour férié français) :
  ne jamais écrire « jours ouvrables ».
- **Numéro de commande** : `MLC-AAAA-NNNNNN`

## Données d'entreprise
Voir [`docs/LEGAL.md`](docs/LEGAL.md) § 3 pour la liste des mentions légales à tenir
à jour (RCS, TVA intracommunautaire, capital, adresse, téléphone, médiateur,
assureur).
