import { describe, expect, it } from "vitest";
import { BEREICHE, RECHTE_MATRIX, ROLLEN, darf, darfEntnahmeBuchen, darfPreiseSehen, istRolle, sichtbareBereiche } from "./matrix";

describe("Rechte-Matrix", () => {
  it("hat für jede Rolle jeden Bereich", () => {
    for (const rolle of ROLLEN) {
      expect(Object.keys(RECHTE_MATRIX[rolle]).sort()).toEqual([...BEREICHE].sort());
    }
  });

  it("Werkstatt sieht keine Finanzen und keine Zeiten anderer", () => {
    expect(darf(["werkstatt"], "finanzen", "lesen")).toBe(false);
    expect(darf(["werkstatt"], "zeit_andere", "lesen")).toBe(false);
    expect(darf(["werkstatt"], "zeit_eigene", "bearbeiten")).toBe(true);
  });

  it("Freigeben heisst nicht bearbeiten", () => {
    expect(darf(["geschaeftsleitung"], "belege", "freigeben")).toBe(true);
    expect(darf(["geschaeftsleitung"], "belege", "bearbeiten")).toBe(false);
  });

  it("nur der Administrator bearbeitet Einstellungen", () => {
    for (const rolle of ROLLEN) {
      expect(darf([rolle], "einstellungen", "bearbeiten")).toBe(rolle === "administrator");
    }
  });

  it("mehrere Rollen addieren sich", () => {
    expect(darf(["werkstatt", "buchhaltung_personal"], "finanzen", "bearbeiten")).toBe(true);
  });

  it("ohne Rolle kein Zugriff", () => {
    expect(sichtbareBereiche([])).toEqual([]);
  });

  it("erkennt gültige Rollen", () => {
    expect(istRolle("montage")).toBe(true);
    expect(istRolle("chef")).toBe(false);
  });
  it("Werkstatt und Montage sehen keine Preise", () => {
    expect(darfPreiseSehen(["werkstatt"])).toBe(false);
    expect(darfPreiseSehen(["montage"])).toBe(false);
    expect(darfPreiseSehen(["werkstatt", "montage"])).toBe(false);
    for (const r of ["geschaeftsleitung", "auftragsabwicklung", "buchhaltung_personal", "administrator"] as const) {
      expect(darfPreiseSehen([r])).toBe(true);
    }
    expect(darfPreiseSehen(["werkstatt", "auftragsabwicklung"])).toBe(true);
  });
});

describe("Entnahme buchen", () => {
  it("Werkstatt und Montage dürfen entnehmen, Buchhaltung nicht", () => {
    expect(darfEntnahmeBuchen(["werkstatt"])).toBe(true);
    expect(darfEntnahmeBuchen(["montage"])).toBe(true);
    expect(darfEntnahmeBuchen(["auftragsabwicklung"])).toBe(true);
    expect(darfEntnahmeBuchen(["buchhaltung_personal"])).toBe(false);
    expect(darfEntnahmeBuchen(["geschaeftsleitung"])).toBe(false);
  });
});
