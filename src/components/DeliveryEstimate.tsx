"use client";

import { useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Truck } from "lucide-react";
import { shippingMethodFor } from "@/lib/cart";
import { deliveryWindow, formatDeliveryDate } from "@/lib/deliveryEstimate";

const subscribe = () => () => {};

/**
 * Encadré vert « Livraison en 3 à 5 jours ouvrés, prévue entre … et … ».
 *
 * Les délais sont ceux de la livraison standard, la même source que le panier
 * et la caisse. Les dates dépendent du jour de la visite : la fiche produit
 * étant mise en cache, elles sont calculées dans le navigateur, après
 * hydratation, pour ne jamais afficher la fourchette du jour de la mise en
 * cache. Rien n'est rendu côté serveur.
 */
export function DeliveryEstimate() {
  const t = useTranslations("product");
  const locale = useLocale();
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  if (!hydrated) return null;

  const { minDays, maxDays } = shippingMethodFor("standard");
  const { from, to } = deliveryWindow(minDays, maxDays);

  return (
    <div className="flex items-start gap-3 rounded-md border border-emerald-300 bg-emerald-50 px-4 py-3">
      <Truck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden />
      <div className="text-sm leading-relaxed">
        <p className="font-bold text-foreground">
          {t("deliveryEstimateTitle", { min: minDays, max: maxDays })}
        </p>
        <p className="text-muted-foreground">
          {t.rich("deliveryEstimateText", {
            from: formatDeliveryDate(from, locale),
            to: formatDeliveryDate(to, locale),
            b: (chunks) => <strong className="font-bold text-foreground">{chunks}</strong>,
          })}
        </p>
        <p className="text-muted-foreground">{t("deliveryEstimateCall")}</p>
      </div>
    </div>
  );
}
