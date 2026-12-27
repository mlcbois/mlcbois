/**
 * Adaptateur Tagada (TagadaPay) — pré-câblé, encaissement à finaliser.
 *
 * Pourquoi « pré-câblé » et pas « prêt » : contrairement à Stripe ou Mollie,
 * Tagada ne rend pas, d'après sa documentation publique (docs.tagada.io), une
 * URL de page de paiement hébergée vers laquelle rediriger le client pour un
 * montant libre :
 *   - l'API Payments (POST https://api.tagada.io/v1/payments) crée un paiement
 *     au montant voulu et rend un `client_secret`, mais la saisie de carte et
 *     le 3-D Secure passent ensuite par leur script navigateur
 *     (`@tagadapay/core-js`, confirmPayment) affiché sur notre propre page ;
 *     cette API est de plus « sur demande » pendant sa phase de préversion ;
 *   - le checkout hébergé de l'API Commerce ne connaît que des articles de
 *     leur catalogue (variantId), sans prix libre ni URL de retour.
 * Brancher l'encaissement demande donc une page de paiement côté boutique et un
 * compte Tagada pour l'éprouver. Le reste est déjà en place : clés chiffrées,
 * test de connexion, vérification de signature des notifications.
 *
 * Clés saisies en administration et stockées chiffrées :
 *   - tagada_secret_key      tsk_live_… (ou tsk_test_…), fournie par Tagada
 *   - tagada_store_id        identifiant de la boutique chez Tagada
 *   - tagada_webhook_secret  secret de signature de l'endpoint de notification
 */

import { getIntegrationSecret } from "@/server/integrations";
import { verifyTagadaSignature } from "./tagadaSignature";
import { gatewayWebhookUrl, isPubliclyReachable } from "./webhookUrl";
import type {
  GatewayCheckoutSession,
  GatewayConnectionCheck,
  GatewayWebhookResult,
  PaymentGateway,
} from "./types";

const SECRET_KEY = "tagada_secret_key";
const STORE_ID = "tagada_store_id";
const WEBHOOK_SECRET = "tagada_webhook_secret";

const API_BASE = "https://api.tagada.io/v1";
/** Version d'API figée, comme le recommande Tagada. */
const API_VERSION = "2026-11-01";

export const tagadaGateway: PaymentGateway = {
  meta: {
    id: "tagada",
    label: "Tagada",
    availability:
      "Solution française d'orchestration (routage entre Stripe, Adyen…). API de paiement ouverte sur demande auprès de Tagada.",
    implemented: false,
    caution:
      "Tagada n'offre pas de page de paiement hébergée pour un montant libre : l'encaissement demande d'afficher leur formulaire carte sur la boutique. Enregistrez vos clés et testez la connexion ; l'activation se fera une fois cette page développée et éprouvée avec votre compte.",
    keys: [
      {
        integrationKey: SECRET_KEY,
        label: "Clé secrète",
        hint: "tsk_live_… (ou tsk_test_… pour les essais). Délivrée par le support Tagada.",
      },
      {
        integrationKey: STORE_ID,
        label: "Identifiant de boutique",
        hint: "Identifiant de la boutique (store) dans le tableau de bord Tagada.",
      },
      {
        integrationKey: WEBHOOK_SECRET,
        label: "Secret de signature des notifications",
        hint: "Rendu par Tagada à la création de l'endpoint de notification (webhook).",
        optional: true,
      },
    ],
  },

  async isConfigured(): Promise<boolean> {
    const [secret, store] = await Promise.all([
      getIntegrationSecret(SECRET_KEY),
      getIntegrationSecret(STORE_ID),
    ]);
    return Boolean(secret && store);
  },

  async createCheckoutSession(): Promise<GatewayCheckoutSession> {
    throw new Error(
      "L'encaissement Tagada n'est pas encore branché. Choisissez un autre prestataire actif, ou finalisez l'adaptateur Tagada.",
    );
  },

  async handleWebhook(request: Request): Promise<GatewayWebhookResult> {
    const secret = await getIntegrationSecret(WEBHOOK_SECRET);
    if (!secret) throw new Error("Tagada : secret de signature des notifications absent.");

    const body = await request.text();
    if (!verifyTagadaSignature(body, request.headers.get("x-tagadapay-signature"), secret)) {
      throw new Error("Tagada : signature de notification invalide.");
    }

    // Signature valide, mais le contenu des événements (montant, référence de
    // commande) n'est décrit qu'aux marchands connectés : tant qu'il n'est pas
    // confirmé sur un vrai compte, on accuse réception sans toucher aux
    // commandes plutôt que de deviner des noms de champs.
    return { orderNumber: null, paymentStatus: null };
  },

  async verifyConnection(): Promise<GatewayConnectionCheck> {
    const issues: string[] = [];
    const details: { label: string; value: string }[] = [];
    const webhookUrl = gatewayWebhookUrl("tagada");
    details.push({ label: "URL de notification à déclarer chez Tagada", value: webhookUrl });

    const [secret, store, webhookSecret] = await Promise.all([
      getIntegrationSecret(SECRET_KEY),
      getIntegrationSecret(STORE_ID),
      getIntegrationSecret(WEBHOOK_SECRET),
    ]);

    if (!secret) {
      return {
        ok: false,
        summary: "Clé secrète Tagada absente.",
        issues: ["Enregistrez la clé secrète (tsk_live_… ou tsk_test_…), puis relancez le test."],
        details,
      };
    }

    const mode = secret.startsWith("tsk_live_")
      ? "production"
      : secret.startsWith("tsk_test_")
        ? "test"
        : "inconnu";
    details.push({ label: "Mode de la clé", value: mode });
    if (mode === "inconnu") {
      issues.push("La clé ne commence ni par tsk_live_ ni par tsk_test_ : vérifiez qu'il s'agit bien de la clé secrète.");
    }
    if (!store) issues.push("Identifiant de boutique Tagada absent.");
    if (!webhookSecret) {
      issues.push("Secret de signature des notifications absent : les notifications de Tagada seraient refusées.");
    }

    // Appel en lecture seule : lister un paiement suffit à valider la clé.
    try {
      const response = await fetch(`${API_BASE}/payments?limit=1`, {
        headers: { Authorization: `Bearer ${secret}`, "Payments-Version": API_VERSION },
        cache: "no-store",
      });
      if (response.status === 401 || response.status === 403) {
        return {
          ok: false,
          summary: "Tagada a refusé la clé secrète.",
          issues: [`Réponse ${response.status} : clé invalide ou sans droit de lecture des paiements.`],
          details,
        };
      }
      if (!response.ok) {
        issues.push(`Tagada a répondu ${response.status} : l'API Payments n'est peut-être pas encore ouverte sur ce compte.`);
      }
    } catch (error) {
      return {
        ok: false,
        summary: "Appel à Tagada impossible.",
        issues: [error instanceof Error ? error.message : "Erreur réseau."],
        details,
      };
    }

    if (!isPubliclyReachable(webhookUrl)) {
      issues.push(`L'URL de notification n'est pas publique (${webhookUrl}) : Tagada ne pourra pas l'appeler.`);
    }

    return {
      ok: issues.length === 0,
      summary:
        issues.length === 0
          ? `Clé Tagada valide, mode ${mode}.`
          : `Connexion à Tagada établie, mais la configuration est incomplète.`,
      issues,
      details,
    };
  },
};
