"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ChevronDown, ShoppingBag } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { Count } from "@/components/layout/Count";
import { Card, CardContent } from "@/components/ui/card";
import { ideaVisual, itemVisual, VisualBox, type Visual } from "@/components/people/ideaParts";
import { mergeGifts, type GiftRow } from "@/lib/myGifts";
import { formatApproxPrice, formatPrice, formatPriceRange, sumPriceRanges } from "@/lib/price";
import { cn } from "@/lib/utils";

type Claims = FunctionReturnType<typeof api.lists.myGifts>;
type Ideas = FunctionReturnType<typeof api.savedIdeas.myGifts>;
export type MyGift = GiftRow<Claims[number], Ideas[number]>;

/**
 * Todo lo que vas a regalar, junto: lo que marcaste de las listas que te
 * comparten y las ideas de tus fichas en las que dijiste «Lo regalo yo».
 * `undefined` mientras carga. Lo usan la tarjeta y las filas de «Seres
 * queridos» («Decidido», «Comprado»), con las mismas dos consultas.
 */
export function useMyGifts(): MyGift[] | undefined {
  const { isLoaded, isSignedIn } = useAuth();
  const ready = isLoaded && isSignedIn;
  const claims = useQuery(api.lists.myGifts, ready ? {} : "skip");
  const ideas = useQuery(api.savedIdeas.myGifts, ready ? {} : "skip");
  return useMemo(
    () => (claims && ideas ? mergeGifts(claims, ideas) : undefined),
    [claims, ideas],
  );
}

function giftVisual(g: MyGift): Visual {
  if (g.kind === "claim") return itemVisual({ photoUrl: g.claim.photoUrl, title: g.title });
  const i = g.idea;
  return ideaVisual({
    source: i.source,
    photoUrl: i.photoUrl,
    image: i.imageUrl ? { url: i.imageUrl } : null,
    imageKey: i.imageKey,
    giftType: i.giftType,
  });
}

function giftPrice(g: MyGift): string | null {
  if (!g.price) return null;
  const { minCents, maxCents } = g.price;
  if (minCents === maxCents) {
    if (g.approx) return formatApproxPrice(maxCents);
    // Dividido puede llevar céntimos: los mismos que enseña la tesela.
    if (g.parts !== null) return formatPrice(maxCents);
  }
  return formatPriceRange(minCents, maxCents);
}

/**
 * «Lo que vas a regalar»: tus marcas de «Lo regalo yo», en las listas que te
 * comparten y en las ideas de tus fichas, con lo que suman. Solo las tuyas y
 * solo para ti.
 *
 * Va plegada: «Seres queridos» es donde se aterriza al entrar y donde puede
 * asomarse quien vive contigo, que puede ser justo la persona a la que le vas
 * a regalar. Plegada enseña cuántas cosas son y lo que suman, nunca qué ni
 * para quién (12-dic-2026). Lo comprado va al final y lo dice. Lo que
 * se paga a medias cuenta solo tu parte. Cada fila abre la ficha de su persona.
 */
export function MyGiftsCard({ gifts }: { gifts: MyGift[] | undefined }) {
  const [open, setOpen] = useState(false);

  if (!gifts || gifts.length === 0) return null;
  const total = sumPriceRanges(gifts.filter((g) => !g.removed).map((g) => g.price));

  return (
    <Card className="border-border/60 shadow-sm">
      <CardContent className="p-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="lo-que-vas-a-regalar"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center gap-2 px-5 py-4 text-left"
        >
          <span className="font-heading text-base font-semibold">
            Lo que vas a regalar
            <Count>{gifts.length}</Count>
          </span>
          {total && (
            <span className="ml-auto text-sm font-semibold tabular-nums">
              <span className="sr-only">En total, </span>
              {formatPriceRange(total.minCents, total.maxCents)}
            </span>
          )}
          <ChevronDown
            className={cn(
              "size-4 shrink-0 text-muted-foreground motion-safe:transition-transform",
              !total && "ml-auto",
              open && "rotate-180",
            )}
            aria-hidden
          />
        </button>
        {open && (
          <ul id="lo-que-vas-a-regalar" className="border-t border-border/60">
            {gifts.map((g) => {
              const price = giftPrice(g);
              const where = g.occasionLabel ? `${g.who} · ${g.occasionLabel}` : g.who;
              const body = (
                <>
                  <VisualBox
                    visual={giftVisual(g)}
                    className={cn("size-10 shrink-0 rounded-lg", g.removed && "opacity-60")}
                    iconSize="size-5"
                  />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate font-medium", g.removed && "text-muted-foreground")}>
                      {g.title}
                    </span>
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      {g.bought && (
                        <span className="inline-flex shrink-0 items-center gap-1 font-medium text-brand">
                          <ShoppingBag className="size-3" aria-hidden />
                          Comprado
                          <span aria-hidden>·</span>
                        </span>
                      )}
                      <span className="truncate">
                        {g.removed ? (g.reason === "got" ? "Ya lo tiene" : "Ya no está en su lista") : where}
                      </span>
                    </span>
                  </span>
                  {price && !g.removed && (
                    <span className="shrink-0 text-sm font-medium whitespace-nowrap">{price}</span>
                  )}
                </>
              );
              const row = "flex items-center gap-3 px-5 py-2.5 text-sm";
              return (
                <li key={g.key} className="border-b border-border/60 last:border-b-0">
                  {g.personId ? (
                    <Link
                      href={`/seres-queridos/${g.personId}`}
                      className={cn(row, "transition-colors outline-none hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring")}
                    >
                      {body}
                    </Link>
                  ) : (
                    <div className={row}>{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
