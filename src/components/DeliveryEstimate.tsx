"use client";

import { useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Truck } from "lucide-react";
import { shippingMethodFor } from "@/lib/cart";
import { deliveryWindow, formatDeliveryDate } from "@/lib/deliveryEstimate";

const subscribe = () => () => {};

/**
 * Encadré vert : livraison standard (3 à 5 jours ouvrés) puis express (24 à 48 h),
 * chacune avec sa fourchette de dates.
 *
 * Les délais viennent des modes de livraison du panier, la même source que la
 * caisse. Les dates dépendent du jour de la visite : la fiche produit
 * étant mise en cache, elles sont calculées dans le navigateur, après
 * hydratation, pour ne jamais afficher la fourchette du jour de la mise en
 * cache. Rien n'est rendu côté serveur.
 */
export function DeliveryEstimate() {
  const t = useTranslations("product");
  const locale = useLocale();
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  if (!hydrated) return null;

  const standard = shippingMethodFor("standard");
  const express = shippingMethodFor("express");
  const modes = [
    {
      key: "standard",
      title: t("deliveryEstimateStandard", {
        min: standard.minDays,
        max: standard.maxDays,
      }),
      ...deliveryWindow(standard.minDays, standard.maxDays),
    },
    {
      key: "express",
      title: t("deliveryEstimateExpress"),
      ...deliveryWindow(express.minDays, express.maxDays),
    },
  ];

  return (
    <div className="flex items-start gap-3 rounded-md border border-emerald-300 bg-emerald-50 px-4 py-3">
      <Truck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden />
      <div className="text-sm leading-relaxed">
        {modes.map((mode) => (
          <div key={mode.key} className="mb-2">
            <p className="font-bold text-foreground">{mode.title}</p>
            <p className="text-muted-foreground">
              {t.rich("deliveryEstimateText", {
                from: formatDeliveryDate(mode.from, locale),
                to: formatDeliveryDate(mode.to, locale),
                b: (chunks) => (
                  <strong className="font-bold text-foreground">
                    {chunks}
                  </strong>
                ),
              })}
            </p>
          </div>
        ))}
        <p className="text-muted-foreground">{t("deliveryEstimateCall")}</p>
      </div>
    </div>
  );
}
