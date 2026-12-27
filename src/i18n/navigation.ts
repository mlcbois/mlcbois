import { createElement, useMemo, type ComponentProps } from "react";
import { createNavigation } from "next-intl/navigation";
import { routing, type Locale } from "@/i18n/routing";

// Ces enveloppes ajoutent automatiquement le préfixe de langue aux liens,
// ce qui permet de changer de langue sans quitter la page courante.
//
// Les adresses anglaises sont traduites (`pathnames` dans routing.ts). Le site
// fabrique pourtant ses liens sous forme de chaînes concrètes, par exemple
// `/bois-de-chauffage/vrac/hetre-en-vrac`, et next-intl ne traduit une chaîne
// que si elle est exactement une clé de la table. `resolveHref` retrouve donc
// le modèle (`/bois-de-chauffage/vrac/[product]`) et ses paramètres, pour que
// chaque lien du site, quelle que soit sa forme, sorte traduit en anglais.

const navigation = createNavigation(routing);

type Pathnames = NonNullable<typeof routing.pathnames>;
type Params = Record<string, string | string[]>;
type Query = Record<string, string | number | boolean | readonly (string | number | boolean)[] | undefined>;

/** Lien du site : chaîne concrète, ou modèle et ses paramètres. */
export type Href = string | { pathname: string; params?: Params; query?: Query };

const TEMPLATES = Object.keys(routing.pathnames ?? {}).filter((key) => key.includes("["));

function splitPath(path: string): string[] {
  return path.split("/").filter(Boolean);
}

/** Modèle de la table et paramètres correspondant à un chemin concret. */
function matchTemplate(path: string): { pathname: string; params: Params } | null {
  const segments = splitPath(path);
  for (const template of TEMPLATES) {
    const parts = splitPath(template);
    if (parts.length !== segments.length) continue;
    const params: Params = {};
    const matches = parts.every((part, index) => {
      const dynamic = /^\[(.+)\]$/.exec(part);
      if (dynamic) {
        params[dynamic[1]] = decodeURIComponent(segments[index]);
        return true;
      }
      return part === segments[index];
    });
    if (matches) return { pathname: template, params };
  }
  return null;
}

/**
 * Forme attendue par next-intl : une clé de la table telle quelle, un chemin
 * dynamique converti en modèle + paramètres, tout le reste inchangé (next-intl
 * laisse passer un chemin inconnu sans le traduire).
 */
export function resolveHref(href: Href): Href {
  if (typeof href !== "string") return href;
  const [rawPath, search = ""] = href.split("?", 2);
  const [path, hash = ""] = rawPath.split("#", 2);
  if (!path.startsWith("/") || (routing.pathnames && path in routing.pathnames)) return href;
  const match = matchTemplate(path);
  if (!match) return href;
  const query = search ? (Object.fromEntries(new URLSearchParams(search)) as Query) : undefined;
  // Un ancre éventuelle n'est pas portée par l'objet : elle est rare sur ces
  // pages, et le lien reste correct sans elle.
  void hash;
  return { pathname: match.pathname, params: match.params, ...(query ? { query } : {}) };
}

type NavLinkProps = ComponentProps<typeof navigation.Link>;

export function Link(props: Omit<NavLinkProps, "href"> & { href: Href }) {
  return createElement(navigation.Link, {
    ...(props as NavLinkProps),
    href: resolveHref(props.href) as NavLinkProps["href"],
  });
}

type GetPathnameArgs = Parameters<typeof navigation.getPathname>[0];

export function getPathname(args: Omit<GetPathnameArgs, "href"> & { href: Href; locale: Locale }): string {
  return navigation.getPathname({ ...args, href: resolveHref(args.href) } as GetPathnameArgs);
}

type RedirectArgs = Parameters<typeof navigation.redirect>[0];

export function redirect(args: Omit<RedirectArgs, "href"> & { href: Href; locale: Locale }): never {
  return navigation.redirect({ ...args, href: resolveHref(args.href) } as RedirectArgs);
}

type NavRouter = ReturnType<typeof navigation.useRouter>;
type PushOptions = Parameters<NavRouter["push"]>[1];
type PrefetchOptions = Parameters<NavRouter["prefetch"]>[1];

export function useRouter() {
  const router = navigation.useRouter();
  return useMemo(
    () => ({
      ...router,
      push: (href: Href, options?: PushOptions) =>
        router.push(resolveHref(href) as Parameters<NavRouter["push"]>[0], options),
      replace: (href: Href, options?: PushOptions) =>
        router.replace(resolveHref(href) as Parameters<NavRouter["replace"]>[0], options),
      prefetch: (href: Href, options?: PrefetchOptions) =>
        router.prefetch(resolveHref(href) as Parameters<NavRouter["prefetch"]>[0], options),
    }),
    [router],
  );
}

/**
 * Chemin courant sans préfixe de langue, sous sa forme interne : la clé de la
 * table pour une page traduite (`/livraison`, `/bois-de-chauffage/vrac/[product]`),
 * le chemin tel quel pour les autres.
 */
export const usePathname = navigation.usePathname;

export type { Pathnames };
