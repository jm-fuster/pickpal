import { NextResponse } from "next/server";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { fetchQuery } from "convex/nextjs";
import { api } from "../../../../convex/_generated/api";

/**
 * Sugerencias al compartir una ficha o una lista: con quién compartes ya algo
 * (`api.shareContacts.mine`, que decide quién entra y por qué). Convex solo
 * conoce `clerkUserId`s; nombre y email viven en Clerk y se resuelven aquí,
 * igual que en las rutas de compartir. Solo lectura: no gasta cupo, porque no
 * contesta nada sobre un email que tú escribas, solo sobre cuentas que ya
 * ves en otras pantallas (docs/security.md §9).
 *
 * Si Clerk falla, no hay sugerencias: son una comodidad.
 */
export async function GET() {
  const { getToken } = await auth();
  const token = await getToken({ template: "convex" });
  if (!token) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  let ids: string[];
  try {
    ids = await fetchQuery(api.shareContacts.mine, {}, { token });
  } catch (err) {
    console.error("[share-contacts] convex:", err);
    return NextResponse.json({ contacts: [] });
  }
  if (ids.length === 0) return NextResponse.json({ contacts: [] });

  try {
    const client = await clerkClient();
    const { data } = await client.users.getUserList({ userId: ids, limit: ids.length });
    const byId = new Map(data.map((u) => [u.id, u]));
    const contacts = ids.flatMap((id) => {
      const u = byId.get(id);
      const email = u?.primaryEmailAddress?.emailAddress;
      if (!u || !email) return [];
      const name = [u.firstName, u.lastName].filter(Boolean).join(" ").trim();
      return [{ email: email.toLowerCase(), name: name || null }];
    });
    return NextResponse.json({ contacts });
  } catch (err) {
    console.error("[share-contacts] clerk:", err);
    return NextResponse.json({ contacts: [] });
  }
}
