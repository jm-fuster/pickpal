"use client";

import { FormError } from "@/components/layout/FormError";
import { useState } from "react";
import { Gift } from "lucide-react";
import { useAuth } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../../convex/_generated/api";
import { giftAskYear } from "../../../convex/giftAskRules";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { PriceInput } from "@/components/people/PriceInput";
import { REACTIONS } from "@/lib/options";
import { formatDayMonth } from "@/lib/dates";
import { userErrorMessage } from "@/lib/errors";
import { parsePriceInput } from "@/lib/price";
import { cn } from "@/lib/utils";
import { Notice } from "@/components/people/NoticeStack";

type Candidate = FunctionReturnType<typeof api.giftAsks.pending>[number];
type Ask = Candidate & { askYear: number };
type Reaction = (typeof REACTIONS)[number]["value"];

const firstName = (name: string) => name.trim().split(/\s+/)[0];

/**
 * «¿Qué le regalaste?», arriba en /seres-queridos (8-dic-2026, maqueta HTML aprobada
 * por Jorge). Entre 3 y 21 días después de una fecha pregunta qué se regaló, y
 * la respuesta va al historial de regalos de la ficha. Cuándo sale lo decide
 * `giftAskYear` (convex/giftAskRules.ts). Mismo tinte que «Ya ha nacido»: es un
 * aviso, no una fecha más. Ver docs/design-system.md · «¿Qué le regalaste?».
 */
export function GiftAskCard({ className }: { className?: string }) {
  const { isLoaded, isSignedIn } = useAuth();
  const candidates = useQuery(api.giftAsks.pending, isLoaded && isSignedIn ? {} : "skip");
  const dismiss = useMutation(api.giftAsks.dismiss);
  const [answering, setAnswering] = useState<Ask | null>(null);

  const now = new Date();
  const asks: Ask[] = [];
  for (const c of candidates ?? []) {
    const askYear = giftAskYear(c, now);
    if (askYear !== null) asks.push({ ...c, askYear });
  }

  const sheet = answering && (
    <GiftAskSheet key={`${answering.importantDateId}-${answering.askYear}`} ask={answering} onClose={() => setAnswering(null)} />
  );
  if (asks.length === 0) return sheet || null;

  return (
    <section aria-label="¿Qué le regalaste?" data-notice-group="" className={cn("flex flex-col gap-3", className)}>
      {asks.map((a) => (
        <Notice key={`${a.importantDateId}-${a.askYear}`}>
          <Card
            className="bg-[color-mix(in_oklab,var(--secondary)_8%,var(--card))] shadow-sm ring-secondary/40"
          >
            <CardContent className="flex gap-4 p-5">
              <div
                aria-hidden
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary/15 text-brand-secondary"
              >
                <Gift className="size-5" />
              </div>
              <div className="min-w-0 flex-1 space-y-3">
                <div className="space-y-1">
                  <p className="text-base font-semibold">¿Qué le regalaste a {firstName(a.personName)}?</p>
                  <p className="text-xs text-muted-foreground">
                    {a.label} · {formatDayMonth(a.month, a.day)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setAnswering(a)}>
                    Apuntarlo
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      dismiss({ importantDateId: a.importantDateId, year: a.askYear }).catch((err) =>
                        toast.error(userErrorMessage(err)),
                      )
                    }
                  >
                    Ahora no
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </Notice>
      ))}
      {sheet}
    </section>
  );
}

function GiftAskSheet({ ask, onClose }: { ask: Ask; onClose: () => void }) {
  const create = useMutation(api.giftHistory.create);
  const removeSavedIdea = useMutation(api.savedIdeas.remove);
  const [name, setName] = useState("");
  // La idea guardada elegida con un atajo: al guardar sale de las guardadas,
  // como con «Lo regalé». Escribir otra cosa la suelta.
  const [ideaId, setIdeaId] = useState<Candidate["savedIdeas"][number]["id"] | null>(null);
  const [reaction, setReaction] = useState<Reaction | null>(null);
  const [price, setPrice] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const person = firstName(ask.personName);
  const priceCents = parsePriceInput(price);
  const canSave = name.trim().length > 0 && reaction !== null && priceCents !== "invalid";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave || saving || reaction === null) return;
    setError(null);
    setSaving(true);
    try {
      await create({
        personId: ask.personId,
        giftName: name.trim(),
        occasionLabel: ask.label,
        year: ask.askYear,
        reaction,
        priceCents: priceCents ?? undefined,
      });
      // Si falla, el regalo ya está en el historial: la idea se quita a mano.
      if (ideaId) await removeSavedIdea({ id: ideaId }).catch(() => {});
      toast.success("Guardado");
      onClose();
    } catch (err) {
      setError(userErrorMessage(err, "No se pudo guardar. Inténtalo de nuevo."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="mx-auto max-h-[90dvh] w-full max-w-lg gap-0 overflow-y-auto rounded-t-2xl px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
      >
        <div aria-hidden className="mx-auto mb-3 h-1 w-9 shrink-0 rounded-full bg-input/50" />
        <SheetTitle className="font-heading text-xl leading-tight font-semibold">
          ¿Qué le regalaste a {person}?
        </SheetTitle>
        <SheetDescription className="text-sm text-muted-foreground">
          {ask.label} {ask.askYear}
        </SheetDescription>
        <form onSubmit={submit} className="mt-4 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="ask-regalo">Regalo</Label>
            <Input
              id="ask-regalo"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setIdeaId(null);
              }}
              maxLength={120}
              autoComplete="off"
            />
            {ask.savedIdeas.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {ask.savedIdeas.map((idea) => {
                  const on = ideaId === idea.id;
                  return (
                    <button
                      key={idea.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        setName(idea.title.slice(0, 120));
                        setIdeaId(idea.id);
                      }}
                      className={cn(
                        "touch-target max-w-full truncate rounded-full border px-2.5 py-1 text-xs press press-soft",
                        on
                          ? "border-primary text-foreground"
                          : "border-dashed text-muted-foreground hover:bg-muted active:bg-muted hover:text-foreground",
                      )}
                    >
                      {idea.title}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">¿Le gustó?</legend>
            <div className="grid grid-cols-3 gap-1.5">
              {REACTIONS.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  aria-pressed={reaction === r.value}
                  onClick={() => setReaction(r.value)}
                  className={cn(
                    "h-9 rounded-lg border px-1 text-sm press pointer-coarse:h-11",
                    reaction === r.value
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-card hover:bg-muted active:bg-muted",
                  )}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="space-y-2">
            <Label htmlFor="ask-precio">Precio (opcional)</Label>
            <PriceInput
              id="ask-precio"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              aria-invalid={priceCents === "invalid" ? true : undefined}
            />
          </div>

          <FormError message={error} />
          <div className="flex gap-2 pt-1">
            <Button type="submit" disabled={!canSave} pending={saving} className="flex-1">
              Guardar
            </Button>
            <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
