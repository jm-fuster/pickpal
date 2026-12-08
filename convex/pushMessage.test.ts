import { describe, expect, test } from "vitest";
import { buildPushMessage } from "./pushMessage";

describe("buildPushMessage", () => {
  test("una fecha abre las ideas de esa ocasión", () => {
    const m = buildPushMessage([{ personId: "p1", personName: "Marta López", label: "Cumpleaños", daysUntil: 7 }]);
    expect(m.title).toBe("Cumpleaños de Marta");
    expect(m.body).toBe("En 7 días · Toca para ver ideas");
    expect(m.url).toBe("/seres-queridos/p1/gifts?occasion=Cumplea%C3%B1os");
  });

  test("hoy, mañana y etiqueta que ya dice de quién es", () => {
    expect(buildPushMessage([{ personId: "p", personName: "Leo", label: "Nacimiento de Leo", daysUntil: 0 }])).toMatchObject({
      title: "Nacimiento de Leo (Leo)",
      body: "Hoy · Toca para ver ideas",
    });
    expect(buildPushMessage([{ personId: "p", personName: "Ana", label: "Santo", daysUntil: 1 }]).body).toMatch(/^Mañana/);
  });

  test("varias fechas abren la agenda", () => {
    const m = buildPushMessage([
      { personId: "a", personName: "Marta", label: "Cumpleaños", daysUntil: 2 },
      { personId: "b", personName: "Javier", label: "Santo", daysUntil: 7 },
      { personId: "c", personName: "Ana", label: "Aniversario", daysUntil: 14 },
    ]);
    expect(m).toEqual({ title: "3 fechas en los próximos días", body: "Marta, Javier y Ana.", url: "/agenda" });
  });
});
