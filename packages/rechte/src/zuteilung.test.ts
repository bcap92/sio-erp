import { describe, expect, it } from "vitest";
import { darf } from "./matrix";
import { rollenZuteilen, type Person } from "./zuteilung";

const admin: Person = { id: "a", rollen: ["administrator"] };
const gl: Person = { id: "g", rollen: ["geschaeftsleitung"] };
const ma: Person = { id: "m", rollen: ["werkstatt"] };
const alle = [admin, gl, ma];

describe("Rollenzuteilung", () => {
  it("Administrator kann mehrere Rollen zuteilen", () => {
    const e = rollenZuteilen(admin, ma, ["werkstatt", "montage"], alle);
    expect(e).toEqual({ ok: true, rollen: ["werkstatt", "montage"] });
  });

  it("andere Rollen dürfen nicht zuteilen, auch nicht die Geschäftsleitung", () => {
    expect(rollenZuteilen(gl, ma, ["montage"], alle)).toEqual({ ok: false, grund: "keine_berechtigung" });
    expect(rollenZuteilen(ma, ma, ["administrator"], alle)).toEqual({ ok: false, grund: "keine_berechtigung" });
  });

  it("lehnt unbekannte Rollen ab", () => {
    expect(rollenZuteilen(admin, ma, ["chef"], alle)).toEqual({ ok: false, grund: "unbekannte_rolle" });
  });

  it("entfernt doppelte Rollen", () => {
    const e = rollenZuteilen(admin, ma, ["montage", "montage"], alle);
    expect(e).toEqual({ ok: true, rollen: ["montage"] });
  });

  it("der letzte Administrator kann seine Rolle nicht verlieren", () => {
    expect(rollenZuteilen(admin, admin, ["geschaeftsleitung"], alle)).toEqual({
      ok: false,
      grund: "letzter_administrator",
    });
  });

  it("mit zweitem Administrator ist das Entfernen erlaubt", () => {
    const admin2: Person = { id: "b", rollen: ["administrator"] };
    const e = rollenZuteilen(admin, admin, ["geschaeftsleitung"], [...alle, admin2]);
    expect(e).toEqual({ ok: true, rollen: ["geschaeftsleitung"] });
  });

  it("Rechte mehrerer Rollen addieren sich nach der Zuteilung", () => {
    const e = rollenZuteilen(admin, ma, ["werkstatt", "buchhaltung_personal"], alle);
    if (!e.ok) throw new Error("erwartet ok");
    expect(darf(e.rollen, "finanzen", "bearbeiten")).toBe(true);
    expect(darf(e.rollen, "produktion", "bearbeiten")).toBe(true);
  });
});
