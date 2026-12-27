import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";

// Le layout de la boutique n'envoie au navigateur que les traductions
// utiles partout ; le tunnel de commande a besoin de toutes (adresses,
// livraison, récapitulatif et sélecteur de pays).
export default async function CheckoutLayout({ children }: { children: React.ReactNode }) {
  return <NextIntlClientProvider messages={await getMessages()}>{children}</NextIntlClientProvider>;
}
