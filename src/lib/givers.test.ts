import { describe, expect, it } from "vitest";
import { buyerLine, giversLine, giversPill, joinNames, joinPartsAfterLeaving } from "./givers";

const yo = (...otherGivers: (string | null)[]) => ({ givenBy: "me" as const, otherGivers });
const ajeno = (...otherGivers: (string | null)[]) => ({ givenBy: "other" as const, otherGivers });

describe("quién lo regala", () => {
  it("junta los nombres en español, también delante de i", () => {
    expect(joinNames(["Ana", "Luis"])).toBe("Ana y Luis");
    expect(joinNames(["Ana", "Inés"])).toBe("Ana e Inés");
    expect(joinNames([null, "Ana"])).toBe("Ana y otra persona");
    expect(joinNames([null, null, "Ana"])).toBe("Ana y otras 2 personas");
  });

  it("la línea de la hoja, para quien participa y para quien no", () => {
    expect(giversLine({ givenBy: null, otherGivers: [] })).toBeNull();
    expect(giversLine(yo())).toBe("Lo regalas tú");
    expect(giversLine(yo("Ana"))).toBe("Lo regaláis Ana y tú");
    expect(giversLine(yo("Ana", "Luis"))).toBe("Lo regaláis Ana, Luis y tú");
    expect(giversLine(ajeno("Ana"))).toBe("Lo regala Ana");
    expect(giversLine(ajeno(null))).toBe("Lo regala otra persona");
    expect(giversLine(ajeno("Ana", "Luis"))).toBe("Lo regalan Ana y Luis");
  });

  it("la marca de la foto, corta", () => {
    expect(giversPill(yo())).toBe("Lo regalas tú");
    expect(giversPill(yo("Ana"))).toBe("Con Ana");
    expect(giversPill(yo("Ana", "Luis"))).toBe("Con Ana y 1 más");
    expect(giversPill(ajeno("Ana", "Luis"))).toBe("Lo regalan Ana y Luis");
    expect(giversPill(ajeno("Ana", "Luis", "Eva"))).toBe("Lo regalan Ana y 2 más");
  });

  it("quién lo compró solo se dice si lo regaláis varios", () => {
    expect(buyerLine({ ...yo(), boughtBy: "me", buyerName: null })).toBe("Comprado");
    expect(buyerLine({ ...yo("Ana"), boughtBy: "me", buyerName: null })).toBe("Lo has comprado tú");
    expect(buyerLine({ ...yo("Ana"), boughtBy: "other", buyerName: "Ana" })).toBe("Lo ha comprado Ana");
  });

  it("al salirte, entre cuántos quedaría si vuelves", () => {
    expect(joinPartsAfterLeaving(2, 1)).toBe(2);
    expect(joinPartsAfterLeaving(4, 1)).toBe(3);
    expect(joinPartsAfterLeaving(3, 2)).toBe(3);
  });
});
