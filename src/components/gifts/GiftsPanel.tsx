"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Gift, RefreshCw, X } from "lucide-react";
import { useAuth } from "@clerk/nextjs";
import { useQuery, useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { userErrorMessage } from "@/lib/errors";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { GiftRecommendationCard } from "@/components/gifts/GiftRecommendationCard";
import { GenerationProgress } from "@/components/gifts/GenerationProgress";
import { BackLink } from "@/components/layout/BackLink";
import { EmptyState } from "@/components/layout/EmptyState";
import { LoadingFallback } from "@/components/layout/LoadingFallback";
import { flipExit, useFlip } from "@/components/layout/useFlip";
import { IDEA_KINDS, MIXED_GIFT_TYPE, ideaKindOf, type IdeaKind } from "@/lib/giftCatalog";
import type { GiftRecommendation } from "@/lib/gifts";
import { ALL_STORES, pickEffectiveStores, sanitizeFavoriteStores } from "@/lib/stores";

/** Lo que dura el aviso con «Deshacer» al quitar una guardada, como en «Mi lista». */
const UNDO_MS = 6000;

const formatBudget = (min?: number, max?: number) => {
  const toEur = (v: number) => Math.round(v / 100);
  if (min !== undefined && max !== undefined) return ` · ${toEur(min)}–${toEur(max)}€`;
  if (min !== undefined) return ` · desde ${toEur(min)}€`;
  if (max !== undefined) return ` · hasta ${toEur(max)}€`;
  return "";
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

// Teselas como las de la ficha: dos columnas también en el móvil, tres y cuatro
// con sitio (12-dic-2026; antes, tarjetas de unos 680 px con las tiendas).
const IDEAS_GRID = "grid grid-cols-2 gap-3 @2xl:grid-cols-3 @4xl:grid-cols-4";

interface GiftsPanelProps {
  personId: Id<"people">;
  initialOccasion?: string;
  embedded?: boolean;
  onClose?: () => void;
  backHref?: string;
}

export function GiftsPanel({
  personId,
  initialOccasion,
  embedded = false,
  onClose,
  backHref: _backHref = "/seres-queridos",
}: GiftsPanelProps) {
  const { isLoaded, isSignedIn } = useAuth();
  const ready = isLoaded && isSignedIn;

  const person = useQuery(api.people.getById, ready ? { id: personId } : "skip");
  const events = useQuery(
    api.importantDates.getByPerson,
    ready ? { personId } : "skip",
  );
  const settings = useQuery(api.settings.getMine, ready ? {} : "skip");
  // Ideas ya guardadas para esta persona: sembramos el estado de guardada
  // (marcador relleno) desde la BD para que sobreviva a recargas. El estado local
  // `savedTitles` solo cubre la sesión en curso.
  const savedIdeasForPerson = useQuery(
    api.savedIdeas.getByPerson,
    ready ? { personId } : "skip",
  );
  const favoriteStores =
    settings && settings.favoriteStores.length > 0
      ? sanitizeFavoriteStores(settings.favoriteStores)
      : [...ALL_STORES];

  const [occasionChoice, setOccasionChoice] = useState(initialOccasion ?? "");
  // Si la persona tiene un único evento, se preselecciona como valor derivado
  // (no con setState en un effect, que dispara renders en cascada): `occasionChoice`
  // vacío significa "el usuario no ha elegido", y en ese caso usamos el único
  // evento disponible. Entrar desde la ficha (sin ?occasion) deja de mostrar el
  // selector vacío en el caso más común. Con varios eventos no elegimos por el
  // usuario (presupuestos distintos).
  // Un `?occasion=` de un evento que ya no está (renombrado o borrado, desde
  // un correo viejo) no cuenta como elegido: la ruta ya no genera para él.
  const choice =
    occasionChoice && (!events || events.some((e) => e.label === occasionChoice)) ? occasionChoice : "";
  const occasion = choice || (events && events.length === 1 ? events[0].label : "");
  // La ocasión elegida ahora. El selector sigue activo mientras se genera: si
  // cambia, la respuesta es de la anterior y no se pinta bajo la nueva (se
  // guardaba como suya y los descartes no encontraban la idea).
  const occasionRef = useRef(occasion);
  useEffect(() => {
    occasionRef.current = occasion;
  });
  const [occasionInvalid, setOccasionInvalid] = useState(false);
  // Una tanda mezclada por ocasión; el tipo filtra después (IDEA_KINDS).
  const giftType = MIXED_GIFT_TYPE;
  const [kindFilter, setKindFilter] = useState<IdeaKind | "todas">("todas");
  const [ideas, setIdeas] = useState<GiftRecommendation[] | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [showHeaderRegen, setShowHeaderRegen] = useState(false);
  const [savedTitles, setSavedTitles] = useState<Set<string>>(new Set());
  // Quitar una guardada desde aquí no la borra al momento: el marcador se vacía
  // y el borrado espera a que se cierre el aviso con «Deshacer», como el
  // descarte de abajo y «Quitar» en «Mi lista».
  const [unsavingTitles, setUnsavingTitles] = useState<ReadonlySet<string>>(() => new Set());
  const pendingUnsaves = useRef(new Map<string, { id: Id<"savedIdeas">; toastId: string | number }>());
  // Guardar en curso: dos toques antes de que conteste el servidor no guardan dos veces.
  const savingTitles = useRef(new Set<string>());
  const controlsRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const { ref: flipRef, capture: captureFlip, item: flipItem } = useFlip<HTMLDivElement>();

  const removeIdea = useMutation(api.recommendations.removeIdea);
  const saveIdea = useMutation(api.savedIdeas.save);
  const removeSavedIdea = useMutation(api.savedIdeas.remove);
  const pendingDiscards = useRef<
    Map<
      string,
      {
        idea: GiftRecommendation;
        insertAt: number;
        args: Parameters<typeof removeIdea>[0];
        toastId?: string | number;
      }
    >
  >(new Map());

  // Espejo en ref de las ideas guardadas para poder resolver su `_id` desde los
  // callbacks diferidos del descarte (onDismiss, flush al regenerar/desmontar)
  // con el dato más reciente, no el capturado en el render del toast.
  const savedIdeasRef = useRef(savedIdeasForPerson);
  const eventsRef = useRef(events);
  useEffect(() => {
    savedIdeasRef.current = savedIdeasForPerson;
    eventsRef.current = events;
  }, [savedIdeasForPerson, events]);

  // Un dislike a una idea guardada también la quita de la ficha (descartar = no
  // la quiero). Se confirma junto al `removeIdea` diferido, así "Deshacer" no
  // necesita re-guardarla: hasta que el toast se cierra, nada se ha borrado.
  // Solo si está guardada en la ocasión elegida: la guardada en otra ocasión no
  // se toca desde aquí (decisión 14 de docs/encargo-ocasiones.md). Se compara
  // por el evento, no por `occasionLabel`, que es una foto del nombre al
  // guardar y no sigue a la idea cuando se mueve.
  const discardSavedIdea = (title: string, occasionLabel: string) => {
    const event = (eventsRef.current ?? []).find((e) => e.label === occasionLabel);
    if (!event) return;
    const saved = (savedIdeasRef.current ?? []).find(
      (s) => s.title === title && s.importantDateId === event._id,
    );
    // Descartar la sugerencia de la IA no borra una idea apuntada a mano con
    // el mismo título: se llevaba su nota, su enlace y su foto sin avisar.
    if (saved && saved.source !== "own") removeSavedIdea({ id: saved._id }).catch(() => {});
  };

  // Al salir, o al cerrar la pestaña, se confirma lo descartado y lo quitado,
  // y se cierran sus avisos: un «Deshacer» que ya no puede deshacer nada
  // engañaría. Sin `pagehide`, cerrar o recargar con descartes pendientes los
  // perdía (el aviso del descarte no caduca solo), y la siguiente tanda podía
  // repetirlos.
  useEffect(() => {
    const discards = pendingDiscards.current;
    const unsaving = pendingUnsaves.current;
    const flush = () => {
      const pending = [...discards.values()];
      discards.clear();
      for (const { args, toastId } of pending) {
        removeIdea(args).catch(() => {});
        discardSavedIdea(args.ideaTitle, args.occasionLabel);
        if (toastId !== undefined) toast.dismiss(toastId);
      }
      const unsaves = [...unsaving.values()];
      unsaving.clear();
      for (const { id, toastId } of unsaves) {
        removeSavedIdea({ id }).catch(() => {});
        toast.dismiss(toastId);
      }
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!embedded) return;
    const container = scrollContainerRef.current;
    if (!container) return;
    const check = () => {
      const controls = controlsRef.current;
      if (!controls) { setShowHeaderRegen(false); return; }
      const controlsBottom = controls.getBoundingClientRect().bottom;
      const containerTop = container.getBoundingClientRect().top;
      setShowHeaderRegen(controlsBottom < containerTop);
    };
    check();
    container.addEventListener("scroll", check, { passive: true });
    return () => container.removeEventListener("scroll", check);
  }, [embedded, person]);

  useEffect(() => {
    if (embedded) return;
    const check = () => {
      const controls = controlsRef.current;
      if (!controls) { setShowHeaderRegen(false); return; }
      setShowHeaderRegen(controls.getBoundingClientRect().bottom < 0);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, [embedded, person]);

  const cached = useQuery(
    api.recommendations.getByPersonOccasion,
    ready && occasion
      ? { personId, occasionLabel: occasion, giftType }
      : "skip",
  );

  if (!ready || person === undefined) {
    return embedded ? (
      <div className="rounded-2xl border border-border/60 bg-card p-6">
        <LoadingFallback />
      </div>
    ) : (
      <LoadingFallback />
    );
  }

  if (person === null) {
    return (
      <div className="p-8 space-y-3">
        <p>Persona no encontrada.</p>
        {!embedded && (
          <Link href="/seres-queridos" className={cn(buttonVariants({ variant: "outline" }))}>
            Volver
          </Link>
        )}
      </div>
    );
  }

  const hasEvents = !!events && events.length > 0;

  const generate = async () => {
    // El botón se mantiene activo aunque no haya ocasión elegida (mejor que un
    // botón "mudo" deshabilitado): al pulsar sin elegir, guiamos al selector en
    // vez de generar a ciegas. Solo aplica con varios eventos — con uno se
    // auto-selecciona arriba.
    if (!occasion) {
      setOccasionInvalid(true);
      toast.error("Elige primero una ocasión");
      const el = document.getElementById("gift-occasion-trigger");
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
      el?.focus();
      return;
    }
    setLoading(true);
    setIdeas(null);
    setKindFilter("todas");
    setSavedTitles(new Set());
    // Persistimos los descartes pendientes ANTES de regenerar para que el prompt
    // del servidor incluya las ideas recién descartadas (lee
    // `discardedTitles` de las tandas de la persona). El toast de deshacer deja de
    // aplicar una vez regeneramos. Limpiamos el mapa antes de cerrar los toasts
    // para que su `onDismiss` no vuelva a llamar a removeIdea.
    const pending = [...pendingDiscards.current.values()];
    if (pending.length > 0) {
      pendingDiscards.current.clear();
      toast.dismiss();
      await Promise.all(
        pending.map((p) => {
          discardSavedIdea(p.args.ideaTitle, p.args.occasionLabel);
          return removeIdea(p.args).catch(() => {});
        }),
      );
    }
    const requested = occasion;
    try {
      const res = await fetch("/api/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ personId, occasionLabel: requested, giftType }),
      });
      if (!res.ok) {
        // `error` viene ya saneado por nuestra API route; nunca enseñamos
        // detalles internos del proveedor ni el status crudo.
        const data = await res.json().catch(() => ({}));
        toast.error(
          typeof data.error === "string"
            ? data.error
            : "No se pudieron generar ideas, inténtalo de nuevo",
        );
        return;
      }
      const data = (await res.json()) as {
        ideas: GiftRecommendation[];
        remaining?: number;
      };
      // La tanda ya está guardada para su ocasión: al volver a ella, sale.
      if (occasionRef.current === requested) setIdeas(data.ideas);
      if (typeof data.remaining === "number") setRemaining(data.remaining);
    } catch {
      toast.error("No se pudieron generar ideas, inténtalo de nuevo");
    } finally {
      setLoading(false);
    }
  };

  const hasCached = cached !== undefined && cached !== null;
  const showIdeas = ideas ?? (hasCached ? (cached!.ideas as GiftRecommendation[]) : null);

  // Una idea sale guardada (marcador relleno) si está en el set
  // local (guardada en esta sesión) o ya persiste en la ficha, en cualquier
  // ocasión. La clave espeja la dedupe del servidor: misma persona y mismo
  // título son la misma idea (decisión 14 de docs/encargo-ocasiones.md). Sin
  // esto, el marcador se vaciaba al recargar.
  const selectedEvent = events?.find((e) => e.label === occasion);
  const persistedSaved = new Map((savedIdeasForPerson ?? []).map((s) => [s.title, s]));
  const isSaved = (title: string) =>
    !unsavingTitles.has(title) && (savedTitles.has(title) || persistedSaved.has(title));
  // Si la idea está guardada en otra ocasión, la card lo dice: «Ya guardada en
  // Navidad», o «Ya guardada» si está en «Sin ocasión». El generador no la
  // mueve; eso solo se hace desde la ficha.
  const savedElsewhere = (title: string): string | undefined => {
    const saved = persistedSaved.get(title);
    if (!saved || (selectedEvent && saved.importantDateId === selectedEvent._id)) return undefined;
    const where = events?.find((e) => e._id === saved.importantDateId)?.label;
    return where ? `Ya guardada en ${where}` : "Ya guardada";
  };

  // Se puede quitar desde aquí lo guardado en la ocasión elegida. Lo guardado
  // en otra se queda puesto: el generador no lo toca (decisión 14).
  // Una idea que apuntó alguien a mano (`source: "own"`) con el mismo título
  // tampoco: tiene su nota, su enlace y su foto, y se quita desde la ficha.
  const canUnsave = (title: string) =>
    persistedSaved.has(title) && persistedSaved.get(title)?.source !== "own" && !savedElsewhere(title);

  const without = (set: ReadonlySet<string>, title: string) => {
    const next = new Set(set);
    next.delete(title);
    return next;
  };

  const undoUnsave = (title: string) => {
    const pending = pendingUnsaves.current.get(title);
    if (!pending) return;
    pendingUnsaves.current.delete(title);
    toast.dismiss(pending.toastId);
    setUnsavingTitles((prev) => without(prev, title));
  };

  const commitUnsave = (title: string) => {
    const pending = pendingUnsaves.current.get(title);
    if (!pending) return;
    pendingUnsaves.current.delete(title);
    removeSavedIdea({ id: pending.id })
      .then(() => {
        setSavedTitles((prev) => without(prev, title));
        setUnsavingTitles((prev) => without(prev, title));
      })
      .catch((err) => {
        setUnsavingTitles((prev) => without(prev, title));
        toast.error(userErrorMessage(err, "No se pudo quitar la idea"));
      });
  };

  const handleUnsave = (idea: GiftRecommendation) => {
    const saved = persistedSaved.get(idea.title);
    if (!saved || pendingUnsaves.current.has(idea.title)) return;
    setUnsavingTitles((prev) => new Set(prev).add(idea.title));
    const toastId = toast(`Quitada de la ficha de ${person?.name ?? "esta persona"}`, {
      duration: UNDO_MS,
      action: { label: "Deshacer", onClick: () => undoUnsave(idea.title) },
      onDismiss: () => commitUnsave(idea.title),
      onAutoClose: () => commitUnsave(idea.title),
    });
    pendingUnsaves.current.set(idea.title, { id: saved._id, toastId });
  };

  const handleSave = async (idea: GiftRecommendation) => {
    if (!occasion) return;
    // Volver a marcarla con el «Deshacer» aún abierto es deshacer.
    if (pendingUnsaves.current.has(idea.title)) {
      undoUnsave(idea.title);
      return;
    }
    if (isSaved(idea.title) || savingTitles.current.has(idea.title)) return;
    savingTitles.current.add(idea.title);
    try {
      // Congelamos las tiendas EFECTIVAS que mostró la card, no las crudas de
      // la IA, para que la idea guardada enseñe exactamente lo mismo que se
      // vio: vacío si no encajaba ninguna de las del usuario (la guardada
      // ofrece idealo, como la card). Solo las físicas muestran tiendas.
      // La guardada lleva el tipo de la idea, no el de la tanda: así la ficha
      // sabe si enseñar tiendas.
      const kind = ideaKindOf(idea, giftType);
      const effectiveStores =
        kind === "fisica"
          ? pickEffectiveStores(favoriteStores, idea.suggestedStores).stores
          : undefined;
      await saveIdea({
        personId,
        occasionLabel: occasion,
        importantDateId: selectedEvent?._id,
        title: idea.title,
        description: idea.description,
        priceMinEuros: idea.priceMinEuros,
        priceMaxEuros: idea.priceMaxEuros,
        category: idea.category,
        amazonQuery: idea.amazonQuery,
        suggestedStores: effectiveStores,
        giftType: kind,
        imageKey: idea.imageKey,
        image: idea.image,
        // Congelamos también la tienda de marca resuelta para que la idea
        // guardada enseñe el botón de marca (logo + enlace a la tienda oficial),
        // igual que la card de generación.
        matchedBrandStores: idea.matchedBrandStores,
      });
      setSavedTitles((prev) => new Set(prev).add(idea.title));
      toast.success(`Idea guardada en la ficha de ${person?.name ?? "esta persona"}`);
    } catch (err) {
      toast.error(userErrorMessage(err, "No se pudo guardar la idea"));
    } finally {
      savingTitles.current.delete(idea.title);
    }
  };

  const handleDiscard = (idea: GiftRecommendation, displayIndex: number) => {
    if (pendingDiscards.current.has(idea.title)) return;
    // Quitada de la ficha y ahora descartada: el borrado de la ficha se
    // confirma ya, para que el del descarte no lo intente otra vez.
    commitUnsave(idea.title);
    const args = { personId, occasionLabel: occasion, giftType, ideaTitle: idea.title };
    pendingDiscards.current.set(idea.title, { idea, insertAt: displayIndex, args });

    // La tarjeta se apaga y después las demás cierran el hueco (useFlip). Se
    // quita por título, no por posición: entre medias pueden irse otras.
    const leaving = flipExit(flipItem(idea.title));
    const remove = () => {
      if (!pendingDiscards.current.has(idea.title)) {
        leaving?.cancel(); // deshecha mientras se apagaba: vuelve a verse
        return;
      }
      captureFlip();
      setIdeas((prev) => (prev ?? showIdeas ?? []).filter((x) => x.title !== idea.title));
    };
    if (leaving) leaving.finished.then(remove, remove);
    else remove();

    const toastId = toast("Descartada. Las próximas ideas evitarán otras parecidas.", {
      duration: Infinity,
      action: {
        label: "Deshacer",
        onClick: () => {
          const pending = pendingDiscards.current.get(idea.title);
          if (!pending) return;
          pendingDiscards.current.delete(idea.title);
          captureFlip();
          setIdeas((prev) => {
            const current = prev ?? [];
            // Deshecha antes de acabar de apagarse: sigue en la lista.
            if (current.some((x) => x.title === pending.idea.title)) return current;
            const next = [...current];
            next.splice(pending.insertAt, 0, pending.idea);
            return next;
          });
        },
      },
      onDismiss: () => {
        if (!pendingDiscards.current.has(idea.title)) return;
        pendingDiscards.current.delete(idea.title);
        removeIdea(args).catch(() => {});
        discardSavedIdea(idea.title, occasion);
      },
    });
    const entry = pendingDiscards.current.get(idea.title);
    if (entry) entry.toastId = toastId;
  };

  // El filtro por tipo, sobre la tanda ya generada: no gasta otra generación.
  // Si el tipo elegido se queda sin ideas (las has descartado), vuelve a «Todas».
  const kindCounts = new Map<IdeaKind, number>();
  for (const idea of showIdeas ?? []) {
    const kind = ideaKindOf(idea, giftType);
    kindCounts.set(kind, (kindCounts.get(kind) ?? 0) + 1);
  }
  const activeKind = kindFilter !== "todas" && kindCounts.get(kindFilter) ? kindFilter : "todas";
  const visibleIdeas = (showIdeas ?? []).filter(
    (idea) => activeKind === "todas" || ideaKindOf(idea, giftType) === activeKind,
  );
  const kindFilters = [
    { value: "todas" as const, label: "Todas", count: showIdeas?.length ?? 0 },
    ...IDEA_KINDS.filter((k) => kindCounts.has(k.value)).map((k) => ({
      value: k.value,
      label: k.label,
      count: kindCounts.get(k.value) ?? 0,
    })),
  ];

  const content = (
    // @container: la rejilla de ideas cuenta columnas por el sitio que tiene
    // (panel estrecho o página entera), como la de la ficha.
    <div className="@container flex flex-col gap-6">
      {!embedded && (
        <div className="space-y-3">
          <BackLink />
          {person && (
            <Link
              href={`/seres-queridos/${personId}`}
              className="flex items-center gap-3 w-fit group"
            >
              <Avatar className="size-9 shrink-0">
                {person.avatarUrl ? <AvatarImage src={person.avatarUrl} /> : null}
                <AvatarFallback>{initials(person.name)}</AvatarFallback>
              </Avatar>
              <span className="font-medium group-hover:underline">{person.name}</span>
            </Link>
          )}
          <h1 className="text-4xl font-medium leading-tight">Ideas de regalo</h1>
        </div>
      )}

      <div ref={controlsRef} className="rounded-2xl border border-dashed border-border/70 bg-card/40 p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          {events && events.length === 1 ? (
            // Con una sola ocasión no hay nada que elegir: un desplegable con
            // una opción solo hacía abrirse para enseñar lo mismo.
            <div className="space-y-2">
              <p className="text-sm leading-none font-medium">Ocasión</p>
              <p className="flex min-h-9 items-center gap-2 text-sm">
                <span aria-hidden className="size-2 shrink-0 rounded-full bg-secondary" />
                <span>
                  {events[0].label}
                  <span className="text-muted-foreground">{formatBudget(events[0].budgetMin, events[0].budgetMax)}</span>
                </span>
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <Label>¿Para qué ocasión?</Label>
              <Select
                value={occasion}
                onValueChange={(v) => {
                  if (!v) return;
                  setOccasionChoice(v);
                  setOccasionInvalid(false);
                  setIdeas(null);
                  setKindFilter("todas");
                  // savedTitles no se vacía: una idea guardada en esta sesión
                  // sigue guardada al cambiar de ocasión, porque misma persona y
                  // mismo título son la misma idea en cualquier ocasión.
                }}
              >
                <SelectTrigger
                  id="gift-occasion-trigger"
                  aria-label="Ocasión"
                  aria-invalid={occasionInvalid || undefined}
                  className="w-full sm:w-56"
                >
                  <SelectValue placeholder="Elige una ocasión" />
                </SelectTrigger>
                <SelectContent>
                  {events && events.length > 0 ? (
                    events.map((ev) => (
                      <SelectItem key={ev._id} value={ev.label}>
                        {ev.label}
                        {formatBudget(ev.budgetMin, ev.budgetMax)}
                      </SelectItem>
                    ))
                  ) : (
                    <SelectItem value="__none__" disabled>
                      Sin ocasiones guardadas
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
          )}
          {/* Desktop: botón inline junto al selector de ocasión */}
          <Button
            size="lg"
            className="hidden sm:inline-flex sm:w-auto"
            onClick={generate}
            disabled={loading || !hasEvents}
          >
            {hasCached ? (
              <RefreshCw className="size-4" aria-hidden />
            ) : (
              <Gift className="size-4" aria-hidden />
            )}
            {loading ? "Generando…" : hasCached ? "Regenerar" : "Generar 9 ideas"}
          </Button>
        </div>

        {/* Móvil: botón debajo de la ocasión */}
        <Button
          size="lg"
          className="w-full sm:hidden"
          onClick={generate}
          disabled={loading || !hasEvents}
        >
          {hasCached ? (
            <RefreshCw className="size-4" aria-hidden />
          ) : (
            <Gift className="size-4" aria-hidden />
          )}
          {loading ? "Generando…" : hasCached ? "Regenerar" : "Generar 9 ideas"}
        </Button>

        {hasCached && !loading && (
          <p className="text-xs text-muted-foreground">
            Regenerar gasta una de tus generaciones del día.
          </p>
        )}
        {remaining !== null && !loading && (
          <p className="text-xs text-muted-foreground">
            Te quedan {remaining} {remaining === 1 ? "generación" : "generaciones"} hoy.
          </p>
        )}
      </div>

      {/* Anuncio para lectores de pantalla del estado de la generación */}
      <p role="status" aria-live="polite" className="sr-only">
        {loading
          ? "Generando ideas de regalo…"
          : ideas
            ? `${ideas.length} ideas de regalo generadas`
            : ""}
      </p>

      {loading ? (
        <div className="flex flex-col gap-4">
          <GenerationProgress regenerate={hasCached} />
          {/* Las mismas columnas que las tarjetas que vienen, y respirando una
              tras otra en orden de lectura (animate-breathe, 120 ms entre
              ellas): se repasan, no se van llenando, que fingiría progreso. */}
          <div className={IDEAS_GRID} aria-hidden>
            {Array.from({ length: 9 }).map((_, i) => (
              <div
                key={i}
                className="h-48 rounded-xl border border-dashed border-border/60 bg-muted/40 motion-safe:animate-breathe"
                style={{ animationDelay: `${i * 120}ms` }}
              />
            ))}
          </div>
        </div>
      ) : showIdeas && showIdeas.length > 0 ? (
        <div className="flex flex-col gap-3">
          {/* Solo si la tanda mezcla tipos. El marcado lleva contorno y check,
              como llevaba la ficha de tipo: el fondo solo no se distingue con
              colores forzados. En móvil se desplaza en horizontal. */}
          {kindFilters.length > 2 && (
            <div role="group" aria-label="Filtrar por tipo" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
              {kindFilters.map((f) => {
                const selected = activeKind === f.value;
                return (
                  <Button
                    key={f.value}
                    type="button"
                    size="sm"
                    variant={selected ? "outline" : "ghost"}
                    aria-pressed={selected}
                    onClick={() => setKindFilter(f.value)}
                    className={cn("shrink-0", !selected && "text-muted-foreground")}
                  >
                    {selected && <Check aria-hidden />}
                    {f.label} · {f.count}
                  </Button>
                );
              })}
            </div>
          )}
          <div ref={flipRef} className={IDEAS_GRID}>
            {visibleIdeas.map((idea, i) => (
              <GiftRecommendationCard
                key={idea.title}
                flipKey={idea.title}
                idea={idea}
                index={i}
                giftType={giftType}
                occasionLabel={occasion || undefined}
                favoriteStores={favoriteStores}
                favoriteBrands={person.favoriteBrands}
                saved={isSaved(idea.title)}
                savedElsewhere={savedElsewhere(idea.title)}
                onSave={() => handleSave(idea)}
                onUnsave={canUnsave(idea.title) ? () => handleUnsave(idea) : undefined}
                // La posición en la tanda entera, no en la vista filtrada:
                // «Deshacer» la devuelve a su sitio.
                onDiscard={() => handleDiscard(idea, showIdeas.indexOf(idea))}
              />
            ))}
          </div>
          {/* Las pautas de la API de Pexels piden un enlace visible a Pexels.
              Va fuera de las cards porque el crédito dentro de la cabecera
              visual se descartó (docs/design-system.md · Cards). */}
          {showIdeas.some((idea) => idea.image) && (
            <p className="text-xs text-muted-foreground">
              Fotos de{" "}
              <a
                href="https://www.pexels.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Pexels (abre en una pestaña nueva)"
                className="touch-target underline underline-offset-2 hover:text-foreground"
              >
                Pexels
              </a>
              .
            </p>
          )}
        </div>
      ) : showIdeas ? (
        /* El usuario descartó las 9 ideas: estado vacío con CTA, no un grid en blanco */
        <EmptyState
          icon={Gift}
          title="Has descartado todas las ideas"
          description="La próxima tanda evitará sugerencias parecidas a las que has descartado."
          cta={
            <Button onClick={generate} disabled={loading} className="hover:bg-primary/80">
              <RefreshCw className="size-4" aria-hidden />
              Generar de nuevo
            </Button>
          }
        />
      ) : events && events.length === 0 ? (
        <EmptyState
          icon={Gift}
          title="Sin ocasiones todavía"
          description="Las ideas se piensan para una ocasión. Apunta su cumpleaños, un aniversario o cualquier otra fecha."
          cta={
            <Link
              href={`/seres-queridos/${personId}`}
              className={cn(buttonVariants({ variant: "outline" }))}
            >
              Añadir una ocasión a {person.name}
            </Link>
          }
        />
      ) : (
        <EmptyState
          icon={Gift}
          title={`Ideas para ${person.name}`}
        />
      )}
    </div>
  );

  if (embedded) {
    return (
      <div className="rounded-2xl border border-border/60 bg-card shadow-sm overflow-hidden h-full flex flex-col">
        {/* Cabecera fija */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-border/40 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar className="size-9 shrink-0">
              {person.avatarUrl ? (
                <AvatarImage src={person.avatarUrl} alt={person.name} />
              ) : null}
              <AvatarFallback>{initials(person.name)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="font-medium truncate">{person.name}</p>
              <p className="text-xs text-muted-foreground">Ideas de regalo</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {/* En el panel de Seres queridos la fila ya no navega: la ficha se abre desde aquí. */}
            <Link
              href={`/seres-queridos/${personId}`}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              Abrir ficha
            </Link>
            {(hasCached || ideas) && (
              <Button
                size="sm"
                onClick={generate}
                disabled={loading}
                className={[
                  "transition-opacity duration-200",
                  showHeaderRegen ? "opacity-100" : "opacity-0 pointer-events-none",
                ].join(" ")}
              >
                <RefreshCw className="size-3.5" aria-hidden />
                {loading ? "Generando…" : "Regenerar"}
              </Button>
            )}
            {onClose && (
              <button
                onClick={onClose}
                className="rounded-md p-2 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                aria-label="Cerrar panel"
              >
                <X className="size-4" aria-hidden />
              </button>
            )}
          </div>
        </div>
        {/* Cuerpo scrollable */}
        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto p-5 [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border/60 [scrollbar-width:thin] [scrollbar-color:hsl(var(--border)/0.6)_transparent]">
          {content}
        </div>
      </div>
    );
  }

  return (
    <main className="flex flex-1 flex-col gap-8 p-4 sm:p-6 lg:p-8 max-w-6xl">
      {/* Header fijo móvil — aparece con fade cuando los controles salen de pantalla */}
      <div
        aria-hidden={!showHeaderRegen}
        className={[
          "fixed top-0 left-0 right-0 z-40 xl:hidden",
          "flex items-center justify-between gap-3 px-4 py-3",
          "bg-background/90 backdrop-blur-sm border-b border-border/40",
          "transition-all duration-200",
          showHeaderRegen
            ? "opacity-100 translate-y-0"
            : "opacity-0 motion-safe:-translate-y-1 pointer-events-none",
        ].join(" ")}
      >
        <Link
          href={`/seres-queridos/${personId}`}
          className="flex items-center gap-3 min-w-0"
        >
          <Avatar className="size-8 shrink-0">
            {person.avatarUrl ? <AvatarImage src={person.avatarUrl} alt={person.name} /> : null}
            <AvatarFallback>{initials(person.name)}</AvatarFallback>
          </Avatar>
          <span className="font-medium text-sm truncate">{person.name}</span>
        </Link>
        {(hasCached || ideas) && (
          <Button size="sm" onClick={generate} disabled={loading} className="shrink-0">
            <RefreshCw className="size-3.5" aria-hidden />
            {loading ? "Generando…" : "Regenerar"}
          </Button>
        )}
      </div>
      {content}
    </main>
  );
}
