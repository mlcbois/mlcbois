import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AlertTriangle, CheckCircle2, Info, ShieldCheck, XCircle } from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { formatPrice } from "@/server/store";
import { getOrderByNumber, type OrderAddress, type OrderRecord } from "@/server/orders";
import {
  BANK_TRANSFER_METHOD_KEY,
  getBankTransferSettings,
  isBankTransferConfigured,
} from "@/server/bankTransfer";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/orderStatus";

type ConfirmationParams = Promise<{ locale: string; orderNumber: string }>;
type ConfirmationSearch = Promise<{ token?: string; paiement?: string }>;

// La commande contient l'adresse complète du client : la page n'est accessible
// qu'avec le jeton remis à la fin du tunnel, jamais avec le seul numéro.
export const dynamic = "force-dynamic";

/**
 * Moyens de paiement encaissés par un prestataire en ligne : la page affiche un
 * avis « paiement à confirmer » tant que le prestataire n'est pas branché.
 */
const PROVIDER_KEYS = new Set(["paypal", "carte-bancaire"]);

/**
 * En-tête de la page de confirmation, choisi sur le statut réel du paiement.
 *
 * Le point de départ est le statut en base, jamais l'URL de retour : un client
 * qui ferme l'onglet de la page de paiement ne repasse par aucune des deux URL
 * déclarées au prestataire, et Square n'accepte même qu'une seule adresse de
 * redirection. Le paramètre `paiement=interrompu` n'affine donc que le texte
 * d'un cas déjà détecté autrement.
 *
 * Enjeu : une commande dont le paiement en ligne n'a pas abouti ne doit jamais
 * s'afficher sous un « Merci pour votre commande » assorti d'une coche verte.
 * Le virement, lui, reste un succès normal — la commande est bien enregistrée,
 * le règlement suit par un autre canal.
 */
function confirmationTone(
  order: OrderRecord,
  interrompu: boolean,
): { tone: "success" | "warning" | "danger"; titleKey: string; textKey: string } {
  if (order.paymentStatus === "bezahlt") {
    return { tone: "success", titleKey: "confirmation.title", textKey: "confirmation.paidText" };
  }
  if (order.paymentStatus === "fehlgeschlagen") {
    return {
      tone: "danger",
      titleKey: "confirmation.failedTitle",
      textKey: "confirmation.failedText",
    };
  }
  // Statut « en attente » sur un moyen encaissé en ligne : le client est passé
  // par le prestataire sans aller au bout, ou le paiement n'est pas encore
  // confirmé. Dans les deux cas, rien n'a été encaissé à cette seconde.
  if (PROVIDER_KEYS.has(order.paymentMethodKey)) {
    return {
      tone: "warning",
      titleKey: interrompu ? "confirmation.interruptedTitle" : "confirmation.pendingTitle",
      textKey: interrompu ? "confirmation.interruptedText" : "confirmation.pendingText",
    };
  }
  // Virement ou autre règlement hors ligne : la commande est prise, le paiement
  // se fait ensuite. C'est le parcours nominal, pas un incident.
  return { tone: "success", titleKey: "confirmation.title", textKey: "confirmation.subtitle" };
}

const TONE_STYLES = {
  success: { icon: CheckCircle2, color: "text-[#16a34a]", box: "border-border bg-white" },
  warning: { icon: AlertTriangle, color: "text-[#b45309]", box: "border-[#fcd34d] bg-[#fffbeb]" },
  danger: { icon: XCircle, color: "text-[#dc2626]", box: "border-[#fca5a5] bg-[#fef2f2]" },
} as const;

export async function generateMetadata({
  params,
}: {
  params: ConfirmationParams;
}): Promise<Metadata> {
  const { locale, orderNumber } = await params;
  const t = await getTranslations({ locale, namespace: "checkout" });
  return {
    title: t("confirmation.metaTitle", { orderNumber: decodeURIComponent(orderNumber) }),
    robots: { index: false, follow: false },
  };
}

export default async function OrderConfirmationPage({
  params,
  searchParams,
}: {
  params: ConfirmationParams;
  searchParams: ConfirmationSearch;
}) {
  const { locale, orderNumber } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const { token, paiement } = await searchParams;
  const t = await getTranslations({ locale, namespace: "checkout" });

  const order = token
    ? await getOrderByNumber(decodeURIComponent(orderNumber), token)
    : undefined;

  if (!order) {
    return (
      <>
        <Header />
        <main className="flex-1 bg-muted/40">
          <div className="mx-auto max-w-screen-md px-3 py-16">
            <div className="rounded-sm border border-border bg-white p-8 text-center">
              <h1 className="text-2xl font-black text-foreground">
                {t("confirmation.notFoundTitle")}
              </h1>
              <p className="mt-3 text-sm text-muted-foreground">{t("confirmation.notFoundText")}</p>
              <Link
                href="/"
                className="mt-6 inline-block rounded-sm bg-primary px-6 py-2.5 text-sm font-bold text-primary-foreground hover:brightness-110"
              >
                {t("confirmation.continueShopping")}
              </Link>
            </div>
          </div>
        </main>
        <Footer />
      </>
    );
  }

  const language = locale === "en" ? "en" : "fr";
  const orderDate = new Intl.DateTimeFormat(language === "en" ? "en-GB" : "fr-FR", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(new Date(order.createdAt));

  const headline = confirmationTone(order, paiement === "interrompu");
  const HeadlineIcon = TONE_STYLES[headline.tone].icon;

  return (
    <>
      <Header />
      <main className="flex-1 bg-muted/40">
        <div className="mx-auto max-w-screen-lg px-3 py-8">
          <div className={`mb-6 rounded-sm border p-6 ${TONE_STYLES[headline.tone].box}`}>
            <div className="flex items-start gap-3">
              <HeadlineIcon
                className={`mt-0.5 h-7 w-7 shrink-0 ${TONE_STYLES[headline.tone].color}`}
                aria-hidden
              />
              <div>
                <h1 className="text-2xl font-black text-foreground">{t(headline.titleKey)}</h1>
                <p className="mt-1 text-sm text-muted-foreground">{t(headline.textKey)}</p>
              </div>
            </div>

            <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-border pt-5 sm:grid-cols-3">
              <div>
                <dt className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                  {t("confirmation.orderNumber")}
                </dt>
                <dd className="text-lg font-black text-primary">{order.orderNumber}</dd>
              </div>
              <div>
                <dt className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                  {t("confirmation.orderDate")}
                </dt>
                <dd className="text-sm font-semibold text-foreground">{orderDate}</dd>
              </div>
              <div>
                <dt className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                  {t("confirmation.statusOrder")}
                </dt>
                <dd className="text-sm font-semibold text-foreground">
                  {ORDER_STATUS_LABELS[order.status][language]}
                </dd>
              </div>
            </dl>

            <p className="mt-5 rounded-sm bg-muted px-4 py-3 text-sm text-muted-foreground">
              {t("confirmation.emailNotice", { email: order.email })}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              {/* Articles commandés et montants détaillés */}
              <section className="rounded-sm border border-border bg-white p-5">
                <h2 className="mb-4 text-lg font-black text-foreground">
                  {t("confirmation.itemsTitle")}
                </h2>

                <ul className="divide-y divide-border">
                  {order.items.map((item) => (
                    <li key={item.id} className="flex items-start gap-4 py-3">
                      <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-sm bg-muted">
                        {item.image && (
                          <Image
                            src={item.image}
                            alt={`${item.brand} ${item.name}`}
                            fill
                            sizes="56px"
                            className="object-cover"
                          />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                          {item.brand}
                        </span>
                        {item.path ? (
                          <Link
                            href={item.path}
                            className="block text-sm font-semibold text-foreground hover:text-primary"
                          >
                            {item.name}
                          </Link>
                        ) : (
                          <span className="block text-sm font-semibold text-foreground">
                            {item.name}
                          </span>
                        )}
                        {item.variantLabel && (
                          <span className="block text-xs text-muted-foreground">
                            {item.variantLabel}
                          </span>
                        )}
                        <span className="block text-xs text-muted-foreground">
                          {t("quantityShort", { count: item.quantity })}{" "}
                          {formatPrice(item.unitPriceCents)}
                          {item.sku ? ` · ${item.sku}` : ""}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-black text-foreground">
                        {formatPrice(item.lineTotalCents)}
                      </span>
                    </li>
                  ))}
                </ul>

                <dl className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">{t("subtotal")}</dt>
                    <dd className="font-semibold text-foreground">
                      {formatPrice(order.subtotalCents)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">{t("shipping")}</dt>
                    <dd className="font-semibold text-foreground">
                      {order.shippingCents === 0
                        ? t("shippingFree")
                        : formatPrice(order.shippingCents)}
                    </dd>
                  </div>
                  <div className="flex justify-between border-t border-border pt-2 text-base">
                    <dt className="font-black text-foreground">{t("total")}</dt>
                    <dd className="font-black text-primary">{formatPrice(order.totalCents)}</dd>
                  </div>
                </dl>
                  {order.taxRatePercent > 0 && (
                    <p className="mt-1 text-right text-xs text-muted-foreground">
                      {t("vatIncluded", {
                        rate: order.taxRatePercent,
                        amount: formatPrice(order.taxCents),
                      })}
                    </p>
                  )}
              </section>

              {/* Instructions de paiement selon le mode choisi */}
              <PaymentInstructions order={order} />

              {/* Droit de rétractation — information post-contractuelle (§ 312f BGB) */}
              <section className="rounded-sm border border-border bg-white p-5">
                <h2 className="mb-2 flex items-center gap-2 text-lg font-black text-foreground">
                  <ShieldCheck className="h-5 w-5 text-primary" aria-hidden />
                  {t("confirmation.withdrawalTitle")}
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {t("confirmation.withdrawalText")}
                </p>
                <Link
                  href="/retractation"
                  className="mt-3 inline-block text-sm font-semibold text-primary hover:underline"
                >
                  {t("confirmation.withdrawalLink")}
                </Link>
              </section>
            </div>

            <aside className="space-y-6">
              <section className="rounded-sm border border-border bg-white p-5">
                <h2 className="mb-3 text-sm font-black text-foreground">
                  {t("confirmation.contactTitle")}
                </h2>
                <p className="text-sm text-muted-foreground">{order.email}</p>
                {order.phone && <p className="text-sm text-muted-foreground">{order.phone}</p>}
              </section>

              <section className="rounded-sm border border-border bg-white p-5">
                <h2 className="mb-3 text-sm font-black text-foreground">
                  {t("confirmation.addressTitle")}
                </h2>
                <h3 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                  {t("reviewBilling")}
                </h3>
                <AddressBlock address={order.billing} />
                <h3 className="mt-4 text-xs font-bold tracking-wide text-muted-foreground uppercase">
                  {t("reviewShipping")}
                </h3>
                <AddressBlock address={order.shippingSameAsBilling ? order.billing : order.shipping} />
              </section>

              <section className="rounded-sm border border-border bg-white p-5">
                <h2 className="mb-3 text-sm font-black text-foreground">
                  {t("confirmation.paymentTitle")}
                </h2>
                <p className="text-sm font-semibold text-foreground">{order.paymentMethodLabel}</p>
                {order.paymentMethodFee && (
                  <p className="text-xs text-muted-foreground">{order.paymentMethodFee}</p>
                )}
                <p className="mt-3 text-xs text-muted-foreground">
                  {t("confirmation.statusPayment")}:{" "}
                  <span className="font-semibold text-foreground">
                    {PAYMENT_STATUS_LABELS[order.paymentStatus][language]}
                  </span>
                </p>
              </section>

              <Link
                href="/"
                className="block rounded-sm border border-border bg-white px-5 py-3 text-center text-sm font-bold text-foreground hover:border-primary"
              >
                {t("confirmation.continueShopping")}
              </Link>
            </aside>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}

async function PaymentInstructions({ order }: { order: OrderRecord }) {
  const t = await getTranslations({
    locale: order.locale === "en" ? "en" : "fr",
    namespace: "checkout",
  });

  const total = formatPrice(order.totalCents);
  const key = order.paymentMethodKey;

  // Virement : coordonnées saisies en administration, jamais celles d'un compte
  // de démonstration. Tant qu'aucun IBAN n'est renseigné, on retombe sur le
  // message générique plutôt que d'afficher un cadre vide.
  const bank = key === BANK_TRANSFER_METHOD_KEY ? await getBankTransferSettings() : null;
  const bankReady = bank !== null && isBankTransferConfigured(bank);
  const bankRow = (label: string, value: string, mono = false, full = false) =>
    value.trim() ? (
      <div className={`flex justify-between gap-3 sm:block${full ? " sm:col-span-2" : ""}`}>
        <dt className="text-xs font-bold text-muted-foreground uppercase">{label}</dt>
        <dd className={`font-semibold text-foreground${mono ? " font-mono" : ""}`}>{value}</dd>
      </div>
    ) : null;

  return (
    <section className="rounded-sm border border-border bg-white p-5">
      <h2 className="mb-3 text-lg font-black text-foreground">
        {t("confirmation.instructionsTitle")}
      </h2>

      {bankReady && bank && (
        <>
          <p className="text-sm leading-relaxed text-foreground">
            {t("confirmation.instructions.vorkasse", { total, orderNumber: order.orderNumber })}
          </p>

          <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2 rounded-sm bg-muted p-4 text-sm sm:grid-cols-2">
            {bankRow(t("confirmation.bankHolder"), bank.holder)}
            {bankRow(t("confirmation.bankIban"), bank.iban, true)}
            {bankRow(t("confirmation.bankBic"), bank.bic, true)}
            {bankRow(t("confirmation.bankTransferType"), bank.transferType)}
            {bankRow(t("confirmation.bankReference"), order.orderNumber, false, true)}
          </dl>
        </>
      )}

      {PROVIDER_KEYS.has(key) && (
        <>
          <p className="text-sm leading-relaxed text-foreground">
            {t("confirmation.instructions.provider", { label: order.paymentMethodLabel })}
          </p>
          <p className="mt-3 flex items-start gap-2 rounded-sm bg-muted px-4 py-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
            <span>{t("confirmation.providerNotice", { label: order.paymentMethodLabel })}</span>
          </p>
        </>
      )}

      {!bankReady && !PROVIDER_KEYS.has(key) && (
        <p className="text-sm leading-relaxed text-foreground">
          {t("confirmation.instructions.generic")}
        </p>
      )}
    </section>
  );
}

function AddressBlock({ address }: { address: OrderAddress }) {
  return (
    <div className="mt-1 space-y-0.5 text-sm text-muted-foreground">
      <p className="font-semibold text-foreground">
        {address.firstName} {address.lastName}
      </p>
      {address.company && <p>{address.company}</p>}
      <p>{address.street}</p>
      <p>
        {address.postalCode} {address.city}
      </p>
      <p>{address.country}</p>
    </div>
  );
}
