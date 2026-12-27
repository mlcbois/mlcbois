// Fourchette de livraison estimée, affichée sur la fiche produit.
//
// Les délais se comptent en jours ouvrés : ni samedi, ni dimanche, ni jour
// férié français. Le calcul se fait sur la date du jour à Paris, pas sur celle
// du navigateur : un client à l'étranger doit voir la même fourchette.
//
// Sans dépendance serveur : utilisé par un composant client.

const PARIS = "Europe/Paris";

/** Date civile (sans heure), manipulée en UTC pour éviter tout décalage. */
type CivilDate = Date;

function civil(year: number, monthIndex: number, day: number): CivilDate {
  return new Date(Date.UTC(year, monthIndex, day));
}

function addDays(date: CivilDate, days: number): CivilDate {
  return civil(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days);
}

function key(date: CivilDate): string {
  return date.toISOString().slice(0, 10);
}

/** Dimanche de Pâques (algorithme de Meeus/Jones/Butcher). */
function easterSunday(year: number): CivilDate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return civil(year, month - 1, day);
}

const holidayCache = new Map<number, Set<string>>();

/** Les onze jours fériés de France métropolitaine (hors Alsace-Moselle). */
function frenchHolidays(year: number): Set<string> {
  const cached = holidayCache.get(year);
  if (cached) return cached;
  const easter = easterSunday(year);
  const days = [
    civil(year, 0, 1), // Jour de l'an
    addDays(easter, 1), // Lundi de Pâques
    civil(year, 4, 1), // Fête du travail
    civil(year, 4, 8), // Victoire 1945
    addDays(easter, 39), // Ascension
    addDays(easter, 50), // Lundi de Pentecôte
    civil(year, 6, 14), // Fête nationale
    civil(year, 7, 15), // Assomption
    civil(year, 10, 1), // Toussaint
    civil(year, 10, 11), // Armistice
    civil(year, 11, 25), // Noël
  ];
  const set = new Set(days.map(key));
  holidayCache.set(year, set);
  return set;
}

export function isWorkingDay(date: CivilDate): boolean {
  const weekday = date.getUTCDay();
  if (weekday === 0 || weekday === 6) return false;
  return !frenchHolidays(date.getUTCFullYear()).has(key(date));
}

/** Date obtenue après `count` jours ouvrés, le jour de départ non compris. */
export function addWorkingDays(start: CivilDate, count: number): CivilDate {
  let date = start;
  let remaining = count;
  while (remaining > 0) {
    date = addDays(date, 1);
    if (isWorkingDay(date)) remaining -= 1;
  }
  return date;
}

/** Date du jour à Paris, en date civile. */
export function todayInParis(now: Date = new Date()): CivilDate {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: PARIS,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return civil(get("year"), get("month") - 1, get("day"));
}

export interface DeliveryWindow {
  from: CivilDate;
  to: CivilDate;
}

/** Fourchette de livraison pour une commande passée à `now`. */
export function deliveryWindow(minDays: number, maxDays: number, now: Date = new Date()): DeliveryWindow {
  const today = todayInParis(now);
  return { from: addWorkingDays(today, minDays), to: addWorkingDays(today, maxDays) };
}

/** « mercredi 30 décembre » / « Wednesday 30 December ». */
export function formatDeliveryDate(date: CivilDate, locale: string): string {
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
}
