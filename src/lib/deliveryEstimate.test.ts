import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addWorkingDays, deliveryWindow, formatDeliveryDate, isWorkingDay, todayInParis } from "./deliveryEstimate";

const d = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);

describe("jours ouvrés", () => {
  it("exclut les week-ends et les jours fériés, Pâques compris", () => {
    assert.equal(isWorkingDay(d("2026-12-26")), false); // samedi
    assert.equal(isWorkingDay(d("2026-12-25")), false); // Noël
    assert.equal(isWorkingDay(d("2027-01-01")), false); // jour de l'an
    assert.equal(isWorkingDay(d("2027-03-29")), false); // lundi de Pâques 2027
    assert.equal(isWorkingDay(d("2027-05-06")), false); // Ascension 2027
    assert.equal(isWorkingDay(d("2026-12-28")), true);
  });

  it("saute le 1er janvier dans le décompte", () => {
    // Dimanche 27 décembre 2026 : 3 jours → mercredi 30, 5 jours → lundi 4 janvier.
    assert.equal(iso(addWorkingDays(d("2026-12-27"), 3)), "2026-12-30");
    assert.equal(iso(addWorkingDays(d("2026-12-27"), 5)), "2027-01-04");
  });
});

describe("fourchette de livraison", () => {
  it("part de la date du jour à Paris, pas de celle du navigateur", () => {
    // 23 h 30 UTC le 27 décembre = 00 h 30 le 28 à Paris.
    assert.equal(iso(todayInParis(new Date("2026-12-27T23:30:00Z"))), "2026-12-28");
    const window = deliveryWindow(3, 5, new Date("2026-12-27T10:00:00Z"));
    assert.equal(iso(window.from), "2026-12-30");
    assert.equal(iso(window.to), "2027-01-04");
    const express = deliveryWindow(1, 2, new Date("2026-12-27T10:00:00Z"));
    assert.equal(iso(express.from), "2026-12-28");
    assert.equal(iso(express.to), "2026-12-29");
  });

  it("formate la date en toutes lettres", () => {
    assert.equal(formatDeliveryDate(d("2026-12-30"), "fr"), "mercredi 30 décembre");
    assert.equal(formatDeliveryDate(d("2026-12-30"), "en"), "Wednesday 30 December");
  });
});
