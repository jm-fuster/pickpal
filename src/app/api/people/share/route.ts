import { NextRequest, NextResponse } from "next/server";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { fetchMutation } from "convex/nextjs";
import { ConvexError, type Value } from "convex/values";
import { z } from "zod";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";

const requestSchema = z.object({
  email: z.email("Introduce un email válido").max(254),
  // El tope de verdad lo pone `personShares.MAX_BULK_PEOPLE`; este solo corta
  // antes de tocar Convex una petición desmedida.
  personIds: z.array(z.string().min(1).max(64)).min(1).max(100),
});

const convexMessage = (err: ConvexError<Value>, fallback: string) =>
  typeof err.data === "string" ? err.data : fallback;

/**
 * «Compartir fichas» en Seres queridos: varias fichas con una misma cuenta.
 * Es la ruta de una ficha (`[personId]/share`) para varias: primero gasta la
 * pregunta (`reserveBulkInviteLookup`, que exige que todas sean tuyas), luego
 * resuelve el email en Clerk y por último `inviteMany`, que vuelve a
 * comprobarlo todo. Ver docs/security.md §9.
 */
export async function POST(req: NextRequest) {
  const { userId, getToken } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }
  const token = await getToken({ template: "convex" });
  if (!token) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Parámetros inválidos" }, { status: 400 });
  }
  const email = parsed.data.email.trim().toLowerCase();
  const personIds = parsed.data.personIds as Id<"people">[];

  try {
    await fetchMutation(api.personShares.reserveBulkInviteLookup, { personIds }, { token });
  } catch (err) {
    if (err instanceof ConvexError) {
      return NextResponse.json({ error: convexMessage(err, "No se pudo compartir.") }, { status: 400 });
    }
    // Un id malformado no pasa la validación de argumentos: el mismo 404 que
    // una ficha que no existe (docs/security.md §5).
    console.error("[people/share bulk] reserve lookup:", err);
    return NextResponse.json({ error: "Persona no encontrada." }, { status: 404 });
  }

  let targetUserId: string;
  try {
    const client = await clerkClient();
    const { data } = await client.users.getUserList({ emailAddress: [email] });
    const target = data[0];
    if (!target) {
      return NextResponse.json(
        { error: "No hay ninguna cuenta de PickPal con ese email.", code: "no_account" },
        { status: 404 },
      );
    }
    targetUserId = target.id;
  } catch (err) {
    console.error("[people/share bulk] clerk lookup:", err);
    return NextResponse.json({ error: "No se pudo comprobar ese email." }, { status: 500 });
  }

  if (targetUserId === userId) {
    return NextResponse.json({ error: "No puedes compartir fichas contigo mismo." }, { status: 400 });
  }

  try {
    const { created } = await fetchMutation(
      api.personShares.inviteMany,
      { personIds, clerkUserId: targetUserId },
      { token },
    );
    return NextResponse.json({ ok: true, created });
  } catch (err) {
    if (err instanceof ConvexError) {
      return NextResponse.json({ error: convexMessage(err, "No se pudo compartir.") }, { status: 400 });
    }
    console.error("[people/share bulk] convex invite:", err);
    return NextResponse.json({ error: "No se pudo compartir." }, { status: 500 });
  }
}
