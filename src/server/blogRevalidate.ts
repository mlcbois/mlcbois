import { revalidatePath } from "next/cache";

/**
 * Rafraîchit les pages publiques du blog après un enregistrement.
 *
 * Les motifs de route couvrent les deux langues et tous les articles d'un
 * coup : un changement d'adresse, une dépublication ou une suppression font
 * ainsi disparaître l'ancienne page au lieu de la laisser servie depuis le
 * cache. Le sitemap suit, pour que Google découvre les nouveaux articles.
 */
export function revalidateBlog(): void {
  revalidatePath("/[locale]/blog", "page");
  revalidatePath("/[locale]/blog/[slug]", "page");
  revalidatePath("/sitemap.xml");
}
