# Google Merchant Center — flux et conformité

État au 27 décembre 2026. Boutique : **https://mlc-bois.com** (bois de chauffage en
vrac et sur palette, granulés, bûches compressées), en France et dans certaines villes de
Belgique.

Sources : [spécification des données produit](https://support.google.com/merchants/answer/7052112),
[variantes](https://support.google.com/merchants/answer/6324507),
[multipack](https://support.google.com/merchants/answer/6324488),
[identifiants](https://support.google.com/merchants/answer/6324478),
[exigences de la page de destination](https://support.google.com/merchants/answer/4752265),
[politique de représentation trompeuse](https://support.google.com/merchants/answer/6150127),
[données structurées merchant listing](https://developers.google.com/search/docs/appearance/structured-data/merchant-listing).

---

## 1. Où vit le flux

| Fichier | Rôle |
| --- | --- |
| `src/server/merchant.ts` | Source unique : `buildMerchantRecords()` transforme un produit en une ou plusieurs offres ; `auditMerchantProduct()` alimente le tableau de bord. |
| `src/app/feed/google/route.ts` | Flux XML (RSS 2.0, espace de noms `g:`) — **c'est celui à déclarer**. |
| `src/app/feed/google-csv/route.ts` | Même flux en TSV, en secours. |
| `src/components/seo/ProductJsonLd.tsx` | JSON-LD `Product` ou `ProductGroup`, construit à partir des **mêmes** enregistrements. |
| `src/lib/googleTaxonomy.ts` | Catégorie Google par rayon (ID `625` : combustible et bois de chauffage). |
| `src/lib/productTitle.ts` | Titre « marque + nom » sans répéter la marque, partagé par le flux, le JSON-LD et le `<title>`. |
| `/admin/merchant` | Tableau de bord de conformité, produit par produit. |
| `/admin/merchant/selection` | Choix des produits envoyés dans le flux. |

Flux, JSON-LD et page produit lisent les mêmes prix, la même disponibilité et les mêmes
identifiants : c'est ce qui évite les refus « prix ou disponibilité différents de la page ».

---

## 2. Une offre par variation

Neuf produits ont des variations : longueur de bûche pour le vrac (25 / 33 / 50 cm),
essence pour les palettes (hêtre / chêne). Leurs prix diffèrent : avec une seule offre au
prix le plus bas, la page affichait « à partir de » et Google lisait un prix qui ne
correspondait à aucune variation.

Chaque variation active devient donc une offre distincte :

| Attribut | Valeur |
| --- | --- |
| `id` | `slug-libellé`, ex. `hetre-en-vrac-25-cm` (50 caractères au maximum) |
| `item_group_id` | slug du produit, commun à toutes ses variations |
| `title` | titre du produit + « – 25 cm » ou « – Hêtre » |
| `price` | prix de la variation (remise de campagne appliquée au même ratio que la boutique) |
| `link` | URL de la fiche + `?variante=<id>` : la page s'ouvre avec la variation déjà sélectionnée et son prix affiché |
| `size` / `material` | `size` pour une longueur ou une quantité, `material` pour une essence |

Le JSON-LD passe alors en `ProductGroup` (`productGroupID`, `variesBy`, `hasVariant`), une
`Offer` par variation avec la même URL et le même prix.

---

## 3. Titres, marques, identifiants

- **Titre** : `productDisplayTitle(marque, nom)`. La marque n'est ajoutée que si le nom ne la
  contient pas déjà (« Granulés German Pellets, palette… » et non « German Pellets Granulés
  German Pellets… »).
- **Marque** : celle du fabricant. Les bûches Pini & Kay sont sous la marque « Pini & Kay »
  (corrigé en base le 27/12/2026). « MLC Bois » est réservé au bois préparé par la boutique.
  Les « bûches compressées de résineux » sont des briquettes RUF : marque « RUF » depuis le
  27/12/2026 (leur image actuelle est encore un visuel IA à étiquette inventée, voir § 6).
- **SKU** : en français (`HETRE-VRAC`, `PAL-25-2ST`, `COMPRESSE-RESINEUX-RUF-960`…), sans les
  restes du catalogue allemand (`BUCHE-LOSE`, `RM` pour Raummeter), renommés le 27/12/2026.
- **Multipack** : une palette de sacs d'une marque tierce est un lot composé par la boutique.
  `multipack` est lu dans le nom (« palette de 66 sacs » → `66`), jamais pour la marque MLC Bois.
- **GTIN** : aucun aujourd'hui, donc `identifier_exists=no`. Pour les granulés, saisir dans la
  fiche produit **l'EAN d'un sac** (code-barres du sac, pas de la palette) : avec `multipack`,
  c'est ce que Google attend, et la diffusion s'élargit. Ne jamais inventer de GTIN : un code
  faux peut faire suspendre le compte.

---

## 4. Livraison, retours, prix

Constantes dans `src/server/merchant.ts`, qui **doivent** rester alignées sur les pages
« Livraison » et « Droit de rétractation » :

- **Livraison** (`MERCHANT_SHIPPING`) : standard offerte, 1 jour de préparation et 2 à 4 jours
  de transport. L'express (60 €, 24-48 h) n'est pas dans le flux : il est proposé au panier.
- **Retours** (`MERCHANT_RETURN_POLICY`) : 14 jours de rétractation, **frais de retour à la
  charge du client** (`returnFees = ReturnFeesCustomerResponsibility`). Aucune méthode de
  retour n'est déclarée : une palette ne se renvoie pas par la poste (la page de rétractation
  l'indique et estime le retour entre 90 € et 180 € par palette).
- **TVA** : 10 % (bois de chauffage à usage domestique), déjà comprise dans les prix.
- **Prix barré** : uniquement s'il s'agit du prix le plus bas pratiqué dans les 30 jours
  précédents (art. L112-1-1 du Code de la consommation).

---

## 5. Réglages à faire dans Merchant Center

Ces réglages se font dans l'interface Merchant Center, pas dans le code.

1. **Informations sur l'entreprise** : MLC BOIS, 27 Grande Rue, 21700 Villebichot,
   +33 7 48 41 44 71, contact@mlc-bois.com. Ce doit être la même adresse que dans les
   mentions légales.
2. **Site web** : revendiquer `https://mlc-bois.com` (sans www : www redirige en 301).
3. **Livraison** (Paramètres → Expédition et retours → Livraison) : France, EUR, livraison
   standard gratuite, préparation 1 jour, transport 2 à 4 jours ouvrés, sans minimum de
   commande. Exclure les zones que vous ne desservez pas vraiment.
4. **Politique de retour** (Expédition et retours → Retours), pour la France :
   - délai : 14 jours ;
   - frais de retour : à la charge du client ;
   - mode de retour : ne pas choisir « par courrier » ; indiquer un retour organisé avec le
     vendeur, et mettre en lien la page de politique `https://mlc-bois.com/retractation` ;
   - état accepté : neuf, non utilisé.
5. **Source de données** : Produits → Sources de données → Ajouter → Fichier à une URL :
   `https://mlc-bois.com/feed/google`, récupération quotidienne, pays France, langue français.
6. Attendre le premier traitement (jusqu'à 72 h), puis lire **Produits → Diagnostic**.
7. Tester deux fiches dans le [test des résultats enrichis](https://search.google.com/test/rich-results),
   dont une fiche à variations.

---

## 6. Ce qui reste à la charge du commerçant

- **Photos réelles** de chaque produit, sans texte incrusté ni logo ajouté. Les visuels
  actuels du bois sont générés par IA. Pour le vrac, le texte « MLC BOIS 25cm » en a été
  effacé le 27/12/2026 (Cloudinary `e_gen_remove`, fichiers `*-vrac-sans-texte`). Pour les
  palettes, le gérant a choisi de garder le panneau « BOIS DE CHAUFFAGE … MLC BOIS » : Google
  peut refuser ces images (texte incrusté). Des versions sans panneau existent déjà dans
  Cloudinary (`mlc-bois/products/palette-25cm-sans-texte`, `-30cm-`, `-33cm-`). La palette RUF est un visuel IA avec une étiquette inventée : à
  remplacer par une vraie photo. Certains visuels de granulés viennent du compte Cloudinary
  d'une autre boutique.
- **Preuves des affirmations** encore affichées : humidité inférieure à 18 %, relevé joint à
  chaque livraison, 72 h en séchoir. Ce qui ne peut pas être prouvé doit être retiré (les
  mentions PEFC et « 100 % FR » l'ont été le 27/12/2026).
- **EAN des sacs** de granulés (voir § 3).
- **Moyens de paiement** : le site n'accepte que le virement. Ajouter un paiement par carte
  (Stripe, Mollie et PayPal sont déjà intégrés dans `src/server/gateways/`) rend la boutique
  nettement plus crédible lors de l'examen du compte.

---

## 7. Variable d'environnement

```bash
NEXT_PUBLIC_SITE_URL="https://mlc-bois.com"
```

Toutes les URL du flux et du JSON-LD en dépendent. En production, la valeur vit dans
`~/mlcbois/.env.local` sur O2switch et est figée au build.
