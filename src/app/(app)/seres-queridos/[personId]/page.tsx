"use client";

import Link from "next/link";
import { use, useEffect, useRef, useState } from "react";
import { Check, EyeOff, X } from "lucide-react";
import { useAuth } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import type { FunctionReturnType } from "convex/server";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BackLink } from "@/components/layout/BackLink";
import { LoadingFallback } from "@/components/layout/LoadingFallback";
import { useIndicator, useSwapIn } from "@/components/layout/useIndicator";
import { ShareDialog } from "@/components/people/ShareDialog";
import { HidePersonDialog } from "@/components/people/HidePersonDialog";
import { AddToHistoryDialog, type HistoryValues } from "@/components/people/AddToHistoryDialog";
import { PersonHeader } from "@/components/people/PersonHeader";
import { OccasionPanel } from "@/components/people/OccasionPanel";
import { TheirListsCard } from "@/components/people/TheirListsCard";
import { CareCard, TastesCard, type AboutFields, type BlockEditing } from "@/components/people/AboutPersonCard";
import { BirthProfileOffer, loadImportantDateForm } from "@/components/people/OccasionForms";
import { GiftHistoryCard, loadGiftHistoryForm } from "@/components/people/GiftHistoryCard";
import { ideaGivenCents, type GiveTarget, type SharedList } from "@/components/people/ideaParts";
import { cn } from "@/lib/utils";
import { JUST_CREATED_PARAM, NEW_OCCASION, OCCASION_PARAM } from "@/lib/options";
import { closestOccasionLabel } from "@/lib/dates";
import { userErrorMessage } from "@/lib/errors";
import { joinNames } from "@/lib/givers";
import { occasionChips, selectedChip, type OccasionKey } from "@/lib/occasions";
import { ALL_STORES, sanitizeFavoriteStores, type StoreId } from "@/lib/stores";
import { showsInProfile } from "../../../../../convex/birth";

// ─── Inner component — person is guaranteed loaded ────────────────────────────

type Person = NonNullable<FunctionReturnType<typeof api.people.getById>>;
type Dates = NonNullable<FunctionReturnType<typeof api.importantDates.getByPerson>>;
type GiftHistory = NonNullable<FunctionReturnType<typeof api.giftHistory.getByPerson>>;
type SavedIdeas = NonNullable<FunctionReturnType<typeof api.savedIdeas.getByPerson>>;

type Tab = "regalos" | "sobre";
/** Lo que dura el sello antes de que la tesela salga (globals.css · seal, given-out). */
const STAMP_MS = 1250;

/** Los bloques de datos de la persona; solo uno en edición a la vez. */
type Block = "cabecera" | "gustos" | "cuidado";

/**
 * La ficha de un ser querido (docs/design-system.md · «Ficha de un ser
 * querido» y «Ficha: una ocasión cada vez», 12-dic-2026). «Regalos» va por
 * ocasiones: un chip por ocasión, la elegida con todo lo que tienes pensado
 * para ella, debajo su lista y el historial. Al lado, en una columna de
 * consulta, lo que sabes de ella; en el móvil, la pestaña «Sobre {nombre}»,
 * justo bajo la cabecera.
 */
function PersonDetailContent({
  person,
  dates,
  giftHistory,
  savedIdeas: currentIdeas,
  lists,
  people,
  favoriteStores,
  isOwner,
  hidden,
  justCreated,
  askedOccasion,
}: {
  person: Person;
  dates: Dates;
  giftHistory: GiftHistory;
  savedIdeas: SavedIdeas;
  lists: SharedList[];
  people: Array<{ _id: Id<"people">; name: string; avatarUrl?: string }>;
  favoriteStores: StoreId[];
  isOwner: boolean;
  /** La has ocultado de tu lista (convex/hiddenPeople.ts); `null` si no. */
  hidden: { muted: boolean } | null;
  /** Recién creada desde «Nueva persona»: se abre con «Gustos» en edición. */
  justCreated: boolean;
  /** `?ocasion=`: la ocasión con la que se abre («3 ideas» en la fila de la lista). */
  askedOccasion: string | null;
}) {
  const id = person._id as Id<"people">;
  const router = useRouter();
  const updatePerson = useMutation(api.people.update);
  const removePerson = useMutation(api.people.remove);
  const hidePerson = useMutation(api.hiddenPeople.hide);
  const showPerson = useMutation(api.hiddenPeople.show);
  const removeDate = useMutation(api.importantDates.remove);
  const giveIdea = useMutation(api.savedIdeas.give);
  const createHistoryEntry = useMutation(api.giftHistory.create);
  const markGiven = useMutation(api.lists.markGiven);

  // ── Qué bloque está en edición (cabecera, «Gustos», «Tallas y cuidado») ──
  // Recién creada, «Gustos» abierto con el cursor en «Le gusta»: el alta ya
  // no pregunta por los gustos, y sin ellos las ideas salen flojas.
  const [editing, setEditing] = useState<({ block: Block } & BlockEditing) | null>(
    justCreated && isOwner ? { block: "gustos", field: "interests" } : null,
  );

  // Lo que pide la dirección (recién creada, una ocasión) se lee una vez y
  // sale de la barra: recargar o volver atrás no lo repite.
  useEffect(() => {
    if (justCreated || askedOccasion) window.history.replaceState(null, "", window.location.pathname);
  }, [justCreated, askedOccasion]);
  const blockProps = (block: Block) => ({
    editing: editing?.block === block ? { field: editing.field } : null,
    onEdit: (field?: string) => setEditing({ block, field }),
    onDone: () => setEditing(null),
  });

  // ── Saved indicator ──
  const [savedRecently, setSavedRecently] = useState(false);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // ── Dialogs, tabs, forms ──
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [hideOpen, setHideOpen] = useState(false);
  const [showing, setShowing] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const [deleting, setDeleting] = useState(false);
  const [removingDate, setRemovingDate] = useState<{ date: Dates[number]; ideas: number } | null>(null);
  const [giving, setGiving] = useState<GiveTarget | null>(null);
  // La tesela que acaba de pasar al historial lleva el sello hasta que sale.
  const [stamped, setStamped] = useState<string | null>(null);
  // La idea que acaba de pasar al historial: el servidor ya la ha quitado, pero
  // su tesela sigue un segundo en su sitio con el sello.
  const [leaving, setLeaving] = useState<SavedIdeas[number] | null>(null);
  const savedIdeas =
    leaving && !currentIdeas.some((s) => s._id === leaving._id) ? [...currentIdeas, leaving] : currentIdeas;
  const [historyFresh, setHistoryFresh] = useState(0);
  const [tab, setTab] = useState<Tab>(justCreated && isOwner ? "sobre" : "regalos");
  const panels = useSwapIn<HTMLDivElement>(tab);
  // `?ocasion=nueva` («Añadir ocasión» en la lista) no es una ocasión: abre
  // el formulario para crearla.
  const askedNew = askedOccasion === NEW_OCCASION;
  const [wantedOccasion, setWantedOccasion] = useState<OccasionKey<Id<"importantDates">> | null>(
    askedNew ? null : (askedOccasion as Id<"importantDates"> | null),
  );
  const [creatingOccasion, setCreatingOccasion] = useState(askedNew);
  // En escritorio la ficha sigue montada si se toca «3 ideas» de la persona que
  // ya está abierta: la ocasión pedida se aplica al cambiar, durante el render.
  // Un id que no es suyo no hace nada: `selectedChip` cae en el primero.
  const [seenOccasion, setSeenOccasion] = useState(askedOccasion);
  if (askedOccasion !== seenOccasion) {
    setSeenOccasion(askedOccasion);
    if (askedOccasion === NEW_OCCASION) {
      setCreatingOccasion(true);
      setTab("regalos");
    } else if (askedOccasion) {
      setWantedOccasion(askedOccasion as Id<"importantDates">);
      setTab("regalos");
    }
  }

  // ── Shared save (silent on success, toast on error) ──
  type SaveFields = AboutFields & { name?: string; relationship?: string; avatarUrl?: string };
  const save = async (fields: SaveFields) => {
    try {
      await updatePerson({ id, ...fields });
      clearTimeout(savedTimerRef.current);
      setSavedRecently(true);
      savedTimerRef.current = setTimeout(() => setSavedRecently(false), 2000);
    } catch {
      toast.error("No se pudo guardar");
    }
  };

  const handleRemoveDate = async (dateId: Id<"importantDates">) => {
    try { await removeDate({ id: dateId }); toast.success("Ocasión quitada"); }
    catch { toast.error("No se pudo quitar la ocasión"); }
  };

  const requestRemoveDate = (d: Dates[number]) => {
    // Con ideas guardadas se confirma antes, porque pasan a «Sin ocasión»;
    // sin ideas, como siempre.
    const ideas = savedIdeas.filter((s) => s.importantDateId === d._id).length;
    if (ideas > 0) setRemovingDate({ date: d, ideas });
    else void handleRemoveDate(d._id);
  };

  // «Ya se lo he regalado»: una idea guardada pasa al historial y sale de las
  // ideas; algo de su lista pasa al historial y queda marcado como regalado.
  const handleGiven = async (values: HistoryValues) => {
    if (!giving) return;
    if (giving.kind === "idea") {
      const { idea } = giving;
      // Antes de llamar: al contestar el servidor, la idea ya no está.
      setLeaving(idea);
      try {
        // Historial e idea a la vez: si otra persona la ha pasado ya, falla en
        // lugar de apuntarla dos veces.
        await giveIdea({ id: idea._id, ...values });
      } catch (err) {
        setLeaving(null);
        throw err;
      }
      setStamped(idea._id);
      setTimeout(() => {
        setLeaving(null);
        setStamped(null);
        setHistoryFresh((n) => n + 1);
      }, STAMP_MS);
      return;
    }
    await createHistoryEntry({ personId: id, giftName: giving.title, ...values });
    // Ya está en el historial y el diálogo se cierra. La tesela se queda un
    // segundo con el sello «Regalado» y después sale de lo que tienes pensado.
    const target = giving;
    setStamped(target.claimId);
    void (async () => {
      await new Promise((r) => setTimeout(r, STAMP_MS));
      try {
        await markGiven({ claimId: target.claimId });
        setHistoryFresh((n) => n + 1);
      } catch {
        toast.error("Está en el historial, pero no se pudo marcar como regalado");
      } finally {
        setStamped(null);
      }
    })();
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await removePerson({ id });
      toast.success("Persona eliminada");
      router.push("/seres-queridos");
    } catch (err) {
      toast.error(userErrorMessage(err, `No se pudo eliminar la ficha de ${person.name}`));
      setDeleting(false);
    }
  };

  const handleShow = async () => {
    try {
      await showPerson({ personId: id });
      toast.dismiss(`hide-${id}`);
      toast.success(`${person.name} vuelve a Seres queridos`, {
        description: hidden?.muted ? "Sus avisos ya no están silenciados." : undefined,
      });
      return true;
    } catch (err) {
      toast.error(userErrorMessage(err, `No se pudo mostrar a ${person.name}`));
      return false;
    }
  };

  // Desde la línea de debajo de la cabecera: se va con el botón pulsado, así
  // que el foco pasa a la ficha en vez de perderse.
  const handleShowFromNotice = async () => {
    setShowing(true);
    const shown = await handleShow();
    setShowing(false);
    if (shown) mainRef.current?.focus({ preventScroll: true });
  };

  // Ocultarla cierra la ficha, como borrarla o dejar de verla: la lista de la
  // que acaba de salir es lo que toca ver.
  const handleHide = async (muted: boolean) => {
    try {
      await hidePerson({ personId: id, muted });
    } catch (err) {
      toast.error(userErrorMessage(err, `No se pudo ocultar a ${person.name}`));
      return false;
    }
    toast.success(`Has ocultado a ${person.name}`, {
      id: `hide-${id}`,
      // Como los demás «Deshacer» (`UNDO_MS`).
      duration: 6000,
      description: muted ? "Sus avisos están silenciados." : undefined,
      action: { label: "Deshacer", onClick: () => void handleShow() },
    });
    // Si mientras guardaba se ha ido a otra ficha, no se le saca de ella.
    if (window.location.pathname === `/seres-queridos/${id}`) router.push("/seres-queridos");
    return true;
  };

  const handleMutedChange = async (muted: boolean) => {
    try {
      await hidePerson({ personId: id, muted });
      toast.success(muted ? "Avisos silenciados" : "Avisos activados");
    } catch (err) {
      toast.error(userErrorMessage(err, "No se pudieron cambiar sus avisos"));
    }
  };

  // Una ocasión cada vez: cada idea guardada y cada cosa que has marcado de su
  // lista cuenta en el chip de su ocasión, o en «Sin ocasión».
  const myItems = lists.flatMap((l) => l.items.filter((i) => i.state === "mine"));
  const chips = occasionChips(dates, [
    ...savedIdeas.map((s) => ({ occasionId: s.importantDateId })),
    ...myItems.map((i) => ({ occasionId: i.occasionId })),
  ]);
  const selected = selectedChip(chips, wantedOccasion);
  // Lo que marques de su lista va a la ocasión abierta, si está por llegar.
  const claimOccasion = selected?.kind === "event" ? selected.event : null;
  const birthOffers = isOwner ? dates.filter((d) => showsInProfile(d)) : [];
  const favoriteBrands = person.favoriteBrands ?? [];
  const firstName = person.name.trim().split(/\s+/)[0] || person.name;

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "regalos", label: "Regalos" },
    { id: "sobre", label: `Sobre ${firstName}` },
  ];

  return (
    // @container: desde xl la ficha va al lado de la lista (layout de
    // /seres-queridos) y sus columnas dependen del sitio que le queda, no de
    // la ventana.
    <main ref={mainRef} tabIndex={-1} className="@container flex flex-1 flex-col gap-6 p-4 outline-none sm:p-6 lg:p-8 w-full max-w-6xl xl:sidebar-collapsed:max-w-[86rem] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-(--dur-swap)">
      {/* Desde xl la lista está a la izquierda: no hay a dónde volver. */}
      <BackLink className="xl:hidden" />

      {/* ── Cabecera: foto, nombre y relación, un bloque editable más ── */}
      <PersonHeader
        initial={{ name: person.name, relationship: person.relationship, avatarUrl: person.avatarUrl }}
        isOwner={isOwner}
        save={save}
        onShare={() => setShareOpen(true)}
        hidden={hidden}
        onHide={() => setHideOpen(true)}
        onShow={handleShow}
        onMutedChange={handleMutedChange}
        onDelete={() => setConfirmDeleteOpen(true)}
        trailing={
          // Desde xl la ficha va al lado de la lista: la ✕ la cierra y la
          // lista vuelve a lo ancho (también con Esc o tocando su tarjeta).
          <Link
            href="/seres-queridos"
            aria-label="Cerrar la ficha"
            className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), "hidden xl:inline-flex")}
          >
            <X className="size-4" aria-hidden />
          </Link>
        }
        {...blockProps("cabecera")}
      />

      {hidden && (
        <div className="-mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <p className="flex items-center gap-2">
            <EyeOff className="size-4 shrink-0" aria-hidden />
            {hidden.muted ? "Ficha oculta y avisos silenciados." : "Ficha oculta."}
          </p>
          <Button variant="outline" size="sm" pending={showing} onClick={handleShowFromNotice}>
            Volver a mostrar
          </Button>
        </div>
      )}

      <HidePersonDialog
        personName={person.name}
        isShared={!isOwner}
        open={hideOpen}
        onOpenChange={setHideOpen}
        onHide={handleHide}
      />

      <ShareDialog
        personId={id}
        personName={person.name}
        isOwner={isOwner}
        open={shareOpen}
        onOpenChange={setShareOpen}
      />

      {/* Delete dialog */}
      <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Eliminar a {person.name}?</DialogTitle>
            <DialogDescription>
              Se borrarán también todas sus ocasiones. Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" disabled={deleting}>Cancelar</Button>} />
            <Button variant="destructive" onClick={handleDelete} pending={deleting}>
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Quitar una ocasión con ideas guardadas: avisa de que pasan a «Sin
          ocasión» (decisión 12 de docs/encargo-ocasiones.md). */}
      <Dialog open={removingDate !== null} onOpenChange={(open) => { if (!open) setRemovingDate(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Quitar {removingDate?.date.label}?</DialogTitle>
            <DialogDescription>
              {removingDate?.ideas === 1
                ? "Su idea guardada pasará a «Sin ocasión»."
                : `Sus ${removingDate?.ideas} ideas guardadas pasarán a «Sin ocasión».`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline">Cancelar</Button>} />
            <Button
              variant="destructive"
              onClick={() => {
                if (removingDate) void handleRemoveDate(removingDate.date._id);
                setRemovingDate(null);
              }}
            >
              Quitar ocasión
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* En el móvil, dos pestañas justo bajo la cabecera; desde md, las dos
          columnas a la vez. Desde xl, al lado de la lista, otra vez pestañas
          hasta que caben las dos columnas (56rem de ficha): apiladas, «Gustos»
          quedaba debajo de todas las ideas y no se veía (12-dic-2026). En
          escritorio las pestañas no se estiran. */}
      <PersonTabs tabs={tabs} tab={tab} onChange={setTab} />

      <div ref={panels} className="grid items-start gap-6 md:max-xl:grid-cols-[minmax(0,1fr)_18rem] xl:@4xl:grid-cols-[minmax(0,1fr)_18rem] xl:@5xl:grid-cols-[minmax(0,1fr)_22rem]">
        {/* ── Regalos: la ocasión abierta, su lista y el historial ── */}
        <div
          id="panel-regalos"
          role="tabpanel"
          aria-labelledby="tab-regalos"
          className={cn("min-w-0 space-y-6", tab !== "regalos" && "hidden md:max-xl:block xl:@4xl:block")}
        >
          {/* Ya ha nacido: arriba del todo, porque es una pregunta que espera
              respuesta (docs/design-system.md · «Ficha del bebé»). */}
          {birthOffers.map((d) => (
            <BirthProfileOffer key={d._id} date={d} person={{ name: person.name, relationship: person.relationship }} />
          ))}
          <OccasionPanel
            personId={id}
            personName={firstName}
            personAvatarUrl={person.avatarUrl}
            dates={dates}
            chips={chips}
            selected={selected}
            onSelect={setWantedOccasion}
            creating={creatingOccasion}
            onCreatingChange={setCreatingOccasion}
            savedIdeas={savedIdeas}
            myItems={myItems}
            giftHistory={giftHistory}
            favoriteStores={favoriteStores}
            favoriteBrands={favoriteBrands}
            onGive={setGiving}
            stampedId={stamped}
            onRemoveOccasion={requestRemoveDate}
          />
          <TheirListsCard
            personId={id}
            personName={firstName}
            lists={lists}
            people={people}
            dates={dates}
            occasion={claimOccasion}
            favoriteStores={favoriteStores}
            onGive={setGiving}
          />
          <GiftHistoryCard personId={id} entries={giftHistory} fresh={historyFresh} />
        </div>

        {/* ── Columna de consulta: lo que sabes de ella ── */}
        <div
          id="panel-sobre"
          role="tabpanel"
          aria-labelledby="tab-sobre"
          className={cn("min-w-0 space-y-6", tab !== "sobre" && "hidden md:max-xl:block xl:@4xl:block")}
        >
          <TastesCard
            initial={{ interests: person.interests, favoriteBrands: person.favoriteBrands, notes: person.notes }}
            save={save}
            {...blockProps("gustos")}
          />
          <CareCard
            initial={{
              shoeSize: person.shoeSize,
              clothingSize: person.clothingSize,
              allergies: person.allergies,
              dislikes: person.dislikes,
            }}
            save={save}
            {...blockProps("cuidado")}
          />
        </div>
      </div>

      {/* ── Autosave indicator (fixed, always visible) ──
          El texto se renderiza condicionalmente DENTRO de la región aria-live:
          un cambio de opacidad no se anuncia; la inserción de contenido sí. */}
      <div
        aria-live="polite"
        className={`fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-6 z-50 xl:bottom-6 flex items-center gap-2 rounded-full bg-primary px-3 py-2 text-xs font-medium text-primary-foreground shadow-md transition-all duration-300 ${
          savedRecently ? "opacity-100 translate-y-0" : "opacity-0 motion-safe:translate-y-2 pointer-events-none"
        }`}
      >
        {savedRecently ? (
          <>
            <Check className="size-3" aria-hidden />
            Guardado
          </>
        ) : null}
      </div>

      {/* «Ya se lo he regalado», venga de una idea o de su lista. Una idea
          trae su ocasión; sin evento («Sin ocasión») o desde la lista se
          pregunta, proponiendo la fecha marcada o la más cercana (decisión 13
          de docs/encargo-ocasiones.md, 16 de docs/encargo-lista.md). */}
      <AddToHistoryDialog
        key={giving ? (giving.kind === "idea" ? giving.idea._id : giving.claimId) : "cerrado"}
        gift={giving ? { title: giving.kind === "idea" ? giving.idea.title : giving.title } : null}
        fixedOccasion={
          giving?.kind === "idea" ? dates.find((d) => d._id === giving.idea.importantDateId)?.label : undefined
        }
        defaultOccasion={(giving?.kind === "claim" && giving.occasionLabel) || closestOccasionLabel(dates)}
        defaultPriceCents={giving?.kind === "idea" ? ideaGivenCents(giving.idea) : giving?.priceCents}
        priceFrom={
          giving?.kind === "idea" && giving.idea.givenBy === "me" && giving.idea.otherGivers.length > 0
            ? joinNames(giving.idea.otherGivers, "tú")
            : undefined
        }
        onClose={() => setGiving(null)}
        onConfirm={handleGiven}
      />
    </main>
  );
}

// ─── Page shell — loads data ──────────────────────────────────────────────────

export default function PersonDetailPage({
  params,
}: {
  params: Promise<{ personId: string }>;
}) {
  const { personId } = use(params);
  const id = personId as Id<"people">;
  const searchParams = useSearchParams();
  const justCreated = searchParams.get(JUST_CREATED_PARAM) === "1";
  const askedOccasion = searchParams.get(OCCASION_PARAM);
  const { isLoaded, isSignedIn, userId } = useAuth();
  const ready = isLoaded && isSignedIn;

  const person = useQuery(api.people.getById, ready ? { id } : "skip");
  const dates = useQuery(api.importantDates.getByPerson, ready ? { personId: id } : "skip");
  const giftHistory = useQuery(api.giftHistory.getByPerson, ready ? { personId: id } : "skip");
  const savedIdeas = useQuery(api.savedIdeas.getByPerson, ready ? { personId: id } : "skip");
  const lists = useQuery(api.lists.forPerson, ready ? { personId: id } : "skip");
  const people = useQuery(api.people.getAll, ready ? {} : "skip");
  const settings = useQuery(api.settings.getMine, ready ? {} : "skip");
  const hiddenPeople = useQuery(api.hiddenPeople.mine, ready ? {} : "skip");

  useEffect(() => {
    void loadImportantDateForm();
    void loadGiftHistoryForm();
  }, []);

  if (
    !ready ||
    person === undefined ||
    dates === undefined ||
    giftHistory === undefined ||
    savedIdeas === undefined ||
    lists === undefined ||
    hiddenPeople === undefined
  ) {
    return <LoadingFallback />;
  }

  const favoriteStores =
    settings && settings.favoriteStores.length > 0
      ? sanitizeFavoriteStores(settings.favoriteStores)
      : [...ALL_STORES];

  if (person === null) {
    return (
      <main className="flex flex-1 flex-col gap-4 p-8">
        <p>Persona no encontrada.</p>
        <Link href="/seres-queridos" className={cn(buttonVariants({ variant: "outline" }))}>Volver</Link>
      </main>
    );
  }

  // key fuerza el remount al navegar entre fichas (back/forward): el estado
  // local se siembra desde props una sola vez y, sin remount, la ficha B
  // mostraría datos de A y un blur de autosave los escribiría en B.
  return (
    <PersonDetailContent
      key={person._id}
      person={person}
      dates={dates}
      giftHistory={giftHistory}
      savedIdeas={savedIdeas}
      lists={lists}
      people={people ?? []}
      favoriteStores={favoriteStores}
      isOwner={person.clerkUserId === userId}
      hidden={hiddenPeople.find((h) => h.personId === person._id) ?? null}
      justCreated={justCreated}
      askedOccasion={askedOccasion}
    />
  );
}

/**
 * Las pestañas de la ficha. Componente aparte para que la raya se mida cuando
 * las pestañas ya están en la página, y no mientras la ficha carga.
 */
function PersonTabs({
  tabs,
  tab,
  onChange,
}: {
  tabs: Array<{ id: Tab; label: string }>;
  tab: Tab;
  onChange: (tab: Tab) => void;
}) {
  const { ref: tabsRef, mark: inkRef } = useIndicator<HTMLDivElement>({ active: '[aria-selected="true"]', shape: "bar" }, tab);
  return (
    <div
      ref={tabsRef}
      role="tablist"
      aria-label="Secciones de la ficha"
      className="group/tabs relative -mb-2 flex border-b border-border md:max-xl:hidden xl:@4xl:hidden"
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          id={`tab-${t.id}`}
          aria-selected={tab === t.id}
          aria-controls={`panel-${t.id}`}
          onClick={() => onChange(t.id)}
          className={cn(
            "touch-target flex-1 border-b-2 px-3 pb-2.5 pt-1 text-sm font-medium press press-soft xl:flex-none xl:px-4",
            // Con la raya colocada, la pinta ella; hasta entonces, el borde.
            tab === t.id
              ? "border-primary text-foreground group-data-[ink=on]/tabs:border-transparent"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {t.label}
        </button>
      ))}
      <span
        ref={inkRef}
        aria-hidden
        className="pointer-events-none absolute bottom-0 left-0 h-0.5 bg-primary opacity-0 motion-safe:transition-[transform,width] motion-safe:duration-(--dur-move) motion-safe:ease-(--ease-paper)"
      />
    </div>
  );
}
