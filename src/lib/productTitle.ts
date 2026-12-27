// Titre public d'un produit : marque + nom, sans répéter la marque.
//
// Les fiches de granulés portent la marque dans leur nom (« Granulés German
// Pellets, palette de 66 sacs… ») : préfixer la marque donnait « German Pellets
// Granulés German Pellets… », un titre que Google Merchant Center signale comme
// répétitif et qui ne correspond plus au H1 de la page.
//
// Sans dépendance serveur : utilisé par le flux, le JSON-LD et les métadonnées.

function fold(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Nom du produit pour le titre d'onglet, déjà suivi de « | MLC Bois » : les
 * produits de la marque maison n'y répètent donc pas « MLC Bois » en tête
 * (« Bois de chauffage 25 cm… | MLC Bois » et non « MLC Bois Bois de
 * chauffage… | MLC Bois »). Les autres marques restent nommées.
 */
export function productMetaTitleName(brand: string, name: string): string {
  return fold(brand) === "mlc bois" ? name.trim() : productDisplayTitle(brand, name);
}

/** « Marque Nom », ou le nom seul quand il contient déjà la marque. */
export function productDisplayTitle(brand: string, name: string): string {
  const cleanBrand = brand.trim();
  const cleanName = name.trim();
  if (!cleanBrand) return cleanName;
  if (!cleanName) return cleanBrand;
  const foldedBrand = fold(cleanBrand);
  if (foldedBrand && ` ${fold(cleanName)} `.includes(` ${foldedBrand} `)) return cleanName;
  return `${cleanBrand} ${cleanName}`;
}
