"use client";

import dynamic from "next/dynamic";

// Popup de sortie et bandeau cookies : invisibles au premier affichage
// (le popup attend un geste de sortie, le bandeau ne dépend que d'un cookie
// lu côté navigateur). Les charger après l'hydratation retire leur code du
// démarrage de chaque page et allège le temps de blocage mesuré sur mobile.
const ExitIntentPopup = dynamic(
  () => import("@/components/ExitIntentPopup").then((m) => m.ExitIntentPopup),
  { ssr: false },
);
const CookieConsentBanner = dynamic(
  () => import("@/components/CookieConsentBanner").then((m) => m.CookieConsentBanner),
  { ssr: false },
);

export function DeferredWidgets() {
  return (
    <>
      <ExitIntentPopup />
      <CookieConsentBanner />
    </>
  );
}
