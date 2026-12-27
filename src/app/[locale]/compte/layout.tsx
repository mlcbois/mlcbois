import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";

// Le layout de la boutique n'envoie au navigateur que les traductions
// utiles partout ; l'espace client a besoin de toutes (formulaires du
// compte et sélecteur de pays du tunnel de commande).
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  return <NextIntlClientProvider messages={await getMessages()}>{children}</NextIntlClientProvider>;
}
