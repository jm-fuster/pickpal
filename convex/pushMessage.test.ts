import { describe, expect, test } from "vitest";
import { buildPushMessage } from "./pushMessage";

describe("buildPushMessage", () => {
  test("una fecha abre las ideas de esa ocasión", () => {
    const m = buildPushMessage([{ personId: "p1", dateId: "d1", personName: "Marta López", label: "Cumpleaños", daysUntil: 7 }]);
    expect(m.title).toBe("Cumpleaños de Marta");
    expect(m.body).toBe("En 7 días · Toca para ver ideas");
    expect(m.url).toBe("/seres-queridos/p1/gifts?occasion=Cumplea%C3%B1os");
  });

  test("hoy, mañana y etiqueta que ya dice de quién es", () => {
    expect(buildPushMessage([{ personId: "p", dateId: "d1", personName: "Leo", label: "Nacimiento de Leo", daysUntil: 0 }])).toMatchObject({
      title: "Nacimiento de Leo (Leo)",
      body: "Hoy · Toca para ver ideas",
    });
    expect(buildPushMessage([{ personId: "p", dateId: "d1", personName: "Ana", label: "Santo", daysUntil: 1 }]).body).toMatch(/^Mañana/);
  });

  test("varias fechas abren la agenda", () => {
    const m = buildPushMessage([
      { personId: "a", dateId: "d1", personName: "Marta", label: "Cumpleaños", daysUntil: 2 },
      { personId: "b", dateId: "d1", personName: "Javier", label: "Santo", daysUntil: 7 },
      { personId: "c", dateId: "d1", personName: "Ana", label: "Aniversario", daysUntil: 14 },
    ]);
    expect(m).toEqual({ title: "3 fechas en los próximos días", body: "Marta, Javier y Ana.", url: "/seres-queridos" });
  });

  test("con regalo elegido dice cómo va y abre la ficha en esa ocasión", () => {
    const con = (giftsToBuy: number) =>
      buildPushMessage([{ personId: "p1", dateId: "d1", personName: "Marta", label: "Cumpleaños", daysUntil: 7, giftsToBuy }]);
    expect(con(1)).toEqual({
      title: "Cumpleaños de Marta",
      body: "En 7 días · Te falta comprar el regalo",
      url: "/seres-queridos/p1?ocasion=d1",
    });
    expect(con(2).body).toBe("En 7 días · Te falta comprar 2 regalos");
    expect(con(0)).toMatchObject({ body: "En 7 días · Ya tienes el regalo", url: "/seres-queridos/p1?ocasion=d1" });
  });

  test("con varias fechas suma lo que falta por comprar", () => {
    const fechas = (a?: number, b?: number) =>
      buildPushMessage([
        { personId: "a", dateId: "d1", personName: "Marta", label: "Cumpleaños", daysUntil: 2, giftsToBuy: a },
        { personId: "b", dateId: "d2", personName: "Luis", label: "Santo", daysUntil: 7, giftsToBuy: b },
      ]).body;
    expect(fechas(1)).toBe("Marta y Luis. Te falta comprar 1 regalo");
    expect(fechas(1, 2)).toBe("Marta y Luis. Te falta comprar 3 regalos");
    expect(fechas(0)).toBe("Marta y Luis.");
  });

  test("novedades en listas, solas o con fechas", () => {
    expect(buildPushMessage([], [{ ownerName: "Marta López", count: 2, personId: "p1" }])).toEqual({
      title: "Marta ha apuntado 2 cosas",
      body: "Toca para ver su lista",
      url: "/seres-queridos/p1#lista",
    });
    expect(buildPushMessage([], [{ ownerName: "Marta", count: 1 }, { ownerName: "Javier", count: 3 }])).toEqual({
      title: "Novedades en 2 listas",
      body: "Marta y Javier.",
      url: "/mi-lista",
    });
    expect(
      buildPushMessage([{ personId: "p", dateId: "d1", personName: "Ana", label: "Santo", daysUntil: 2 }], [{ ownerName: "Marta", count: 1 }]).body,
    ).toBe("En 2 días · Toca para ver ideas · Novedades en 1 lista");
  });
});
