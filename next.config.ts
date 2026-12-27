import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/**
 * Nombre de processus de build.
 *
 * Next dimensionne son pool sur `os.cpus()`. Sur un hébergement mutualisé, cet
 * appel renvoie les cœurs de la machine HÔTE et non ceux alloués au conteneur :
 * sur Hostinger, le build a démarré soixante-trois workers. Chacun ouvre son
 * propre client Prisma — jusqu'à dix connexions PostgreSQL — pour aller lire le
 * catalogue, et Neon a rendu « timeout exceeded when trying to connect » bien
 * avant la fin de la collecte.
 *
 * Quatre workers suffisent : la collecte de pages attend la base, elle n'est pas
 * limitée par le processeur. `NEXT_BUILD_CPUS` permet d'en demander plus sur une
 * machine dont on connaît réellement les ressources.
 */
const buildCpus = Number(process.env.NEXT_BUILD_CPUS) || 4;

const nextConfig: NextConfig = {
  // Métadonnées (titre, description, canonical, hreflang, Open Graph) toujours
  // écrites dans le <head>, jamais diffusées en fin de <body>. Next ne le fait
  // d'office que pour une liste de robots connus (Googlebot, Bingbot…) ; les
  // robots des assistants d'IA, les outils d'audit comme Lighthouse et
  // beaucoup d'aperçus de liens n'y figurent pas et lisaient une page sans
  // description. Le coût — attendre generateMetadata avant le premier octet —
  // est négligeable ici : les pages sont servies depuis le cache.
  htmlLimitedBots: /.*/,

  experimental: {
    cpus: buildCpus,
    // Un réveil de Neon (mise en veille après inactivité) peut dépasser le délai
    // de connexion. Une seule reprise transforme cet échec passager en simple
    // ralentissement, au lieu d'un build perdu.
    staticGenerationRetryCount: 1,
    // Moins de workers, chacun traitant davantage de pages : autant de clients
    // Prisma en moins ouverts en parallèle.
    staticGenerationMinPagesPerWorker: 40,
  },

  images: {
    // Les visuels produits sont hébergés chez Cloudinary ; le chemin reste
    // restreint à un dossier du compte pour éviter de servir n'importe quoi.
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
    ],
  },

  async redirects() {
    // Anciennes adresses citées dans le pied de page et le tunnel d'achat :
    // on les conserve en redirection permanente vers les pages réelles.
    const pairs = [
      ["/widerrufsrecht", "/retractation"],
      ["/ruecksendung", "/retours"],
      ["/jobs", "/a-propos"],
      ["/presse", "/a-propos"],
      ["/partnerprogramm", "/a-propos"],
      // Ancien slug affirmant une certification ENplus A1 non détenue (voir
      // docs/research/identifiants-granules.md) — corrigé suite au refus
      // Merchant Center du 23 août 2026 pour déclaration trompeuse.
      [
        "/bois-de-chauffage/granules/limouzi-limouzi-granules-enplus-a1-palette-de-66-sacs-de-15-kg",
        "/bois-de-chauffage/granules/limouzi-limouzi-granules-palette-de-66-sacs-de-15-kg",
      ],
    ];

    return pairs.flatMap(([source, destination]) => [
      { source, destination, permanent: true },
      { source: `/en${source}`, destination: `/en${destination}`, permanent: true },
    ]);
  },
};

export default withNextIntl(nextConfig);
