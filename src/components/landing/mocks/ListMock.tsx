import type { HTMLAttributes, ReactNode } from "react";
import { Check, ChevronRight, ClipboardPaste, Ellipsis, Heart, Plus, StickyNote } from "lucide-react";
import { Count } from "@/components/layout/Count";
import { Card, CardContent } from "@/components/ui/card";
import { MockFrame } from "@/components/landing/MockFrame";
import { beat } from "@/components/landing/motion";
import { SectionTitle, FakeButton, FakeIconButton, ItemVisual, StackCell } from "@/components/landing/mocks/parts";
import { LIST, PERSON } from "@/components/landing/sample";
import { cn } from "@/lib/utils";

// La lista de Marta por sus dos lados, en una sola lista (8-dic-2026): las
// favoritas primero y, debajo del título, solo el precio. ListOwnerMock copia
// OwnerListView (con el enlace «Nota» y QuickAddItem en reposo);
// ListReaderMock, PersonListSection dentro de TheirListsCard. Las piezas
// copian las clases de ItemRow y FavoriteToggle
// (src/components/lista/ListParts.tsx), con la foto de ejemplo que saca la app
// del título (ItemVisual) y sin enlaces. Si cambian los originales, se cambia aquí (lista de sincronía en
// docs/design-system.md).

type MockProps = Omit<HTMLAttributes<HTMLDivElement>, "children">;

type ListEntry = (typeof LIST.top)[number] | (typeof LIST.rest)[number];

// Lo cogido por otra persona se pliega al final; en el ejemplo, solo la báscula.
const TAKEN = LIST.top.filter((i) => i.reader === "taken");
const READER_LIST: { item: ListEntry; favorite: boolean }[] = [
  ...LIST.top.filter((i) => i.reader !== "taken").map((item) => ({ item, favorite: true })),
  ...LIST.rest.map((item) => ({ item, favorite: false })),
];
const OWNER_LIST: { item: ListEntry; favorite: boolean }[] = [
  ...LIST.top.map((item) => ({ item, favorite: true })),
  ...LIST.rest.map((item) => ({ item, favorite: false })),
];

/** ItemRow: baldosa, título, precio y una sola acción. Con `favorite`, el corazón en la esquina de la baldosa. */
function Row({ item, favorite, action }: { item: ListEntry; favorite?: boolean; action: ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <span className="relative shrink-0">
        <ItemVisual title={item.title} className="size-11 rounded-lg" iconSize="size-5" />
        {favorite && (
          <span className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-card shadow-sm ring-1 ring-border/60">
            <Heart className="size-3 fill-current text-brand-secondary" />
          </span>
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug font-medium">{item.title}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{item.price}</p>
      </div>
      {action}
    </div>
  );
}

function HeartToggle({ on }: { on: boolean }) {
  return (
    <span className="grid size-8 shrink-0 place-items-center rounded-full">
      <Heart className={cn("size-4.5", on ? "fill-current text-brand-secondary" : "text-subtle-foreground")} />
    </span>
  );
}

/**
 * Lo que ve Marta de su propia lista. No se mueve nunca: aunque alguien marque
 * algo, en su lado no cambia nada, y eso es lo que la sección cuenta.
 */
export function ListOwnerMock(props: MockProps) {
  return (
    <MockFrame
      tag="Así la ve Marta"
      label={`Así ve Marta su propia lista: cuatro cosas, con el corazón puesto en sus favoritas (${LIST.top.map((i) => i.title.toLowerCase()).join(", ")}), sin saber quién regala qué.`}
      {...props}
    >
      <Card className="@container shadow-sm">
        <CardContent className="space-y-5 p-5">
          {/* Su nota, en su lado, es un enlace que la abre: el texto lo lee
              quien recibe la lista (a la derecha). */}
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <StickyNote className="size-3.5" />
            Nota
          </p>

          <div className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-dashed border-input/50 py-1 pr-1 pl-3 text-sm text-muted-foreground">
            <Plus className="size-4" />
            <span className="flex-1">Apuntar algo</span>
            <span className="inline-flex h-7 items-center gap-1 rounded-[min(var(--radius-md),12px)] bg-muted px-3 text-[0.8rem] font-medium text-foreground">
              <ClipboardPaste className="size-3.5" />
              Pegar
            </span>
          </div>

          <div>
            {OWNER_LIST.map(({ item, favorite }) => (
              <Row key={item.title} item={item} action={<HeartToggle on={favorite} />} />
            ))}
          </div>
        </CardContent>
      </Card>
    </MockFrame>
  );
}

/**
 * Marcar la regadera: «Lo regalo yo» se hunde y se va, y en su sitio queda
 * «Lo regalas tú». Los dos ocupan la misma celda, así que la fila no salta.
 * Es el instante de marcar: en la app la fila sale después de la lista y pasa
 * a la ocasión, con la marca terracota que lleva la regadera en el hero.
 * Desvío asumido: allí el botón es el verde lleno; aquí va en ese terracota
 * suave, para que el único verde lleno de la página sea «Empezar gratis».
 */
function ClaimScene() {
  return (
    <StackCell className="grid shrink-0 items-center justify-items-end">
      <FakeButton variant="outline" size="sm" className="opacity-0" {...beat("press-out", 500, 900)}>
        Lo regalo yo
      </FakeButton>
      <FakeButton
        variant="outline"
        size="sm"
        className="border-brand-secondary/50 bg-secondary/15 dark:bg-secondary/15"
        {...beat("swap-in", 1400)}
      >
        <Check className="text-brand-secondary" />
        Lo regalas tú
      </FakeButton>
    </StackCell>
  );
}

/** La lista de Marta tal como sale en tu ficha de ella: ahí es donde marcas. */
export function ListReaderMock(props: MockProps) {
  return (
    <MockFrame
      tag="Así la ves tú"
      label={`Así la ves tú: una sola lista con sus favoritas primero. Marcas «Lo regalo yo» en la regadera y pasa a «Lo regalas tú»; el hervidor y el delantal siguen libres y la báscula ya la regala otra persona. Un filtro enseña las ${LIST.fitCount} cosas que encajan en lo que pensabas gastar.`}
      {...props}
    >
      <Card className="@container shadow-sm">
        <CardContent className="space-y-4 p-5">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <SectionTitle>La lista de {PERSON.name}</SectionTitle>
              <FakeIconButton icon={Ellipsis} />
            </div>
            <p className="text-xs text-muted-foreground">{PERSON.name} no ve lo que marcas.</p>
          </div>

          <p className="font-heading text-lg leading-snug">«{LIST.about}»</p>

          <div className="flex flex-wrap gap-2">
            <span className="h-8 rounded-full border border-primary bg-primary px-3.5 text-sm leading-[30px] text-primary-foreground">
              Todo
            </span>
            <span className="h-8 rounded-full border border-input px-3.5 text-sm leading-[30px] text-muted-foreground">
              En tu presupuesto<Count>{LIST.fitCount}</Count>
            </span>
          </div>

          <div>
            {READER_LIST.map(({ item, favorite }) => (
              <Row
                key={item.title}
                item={item}
                favorite={favorite}
                action={
                  item.reader === "claim" ? (
                    <ClaimScene />
                  ) : (
                    <FakeButton variant="outline" size="sm" className="shrink-0">
                      Lo regalo yo
                    </FakeButton>
                  )
                }
              />
            ))}
          </div>

          <div className="border-t border-border/60 pt-1">
            <p className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground">
              <ChevronRight className="size-4" />
              Ya lo regala otra persona<Count>{TAKEN.length}</Count>
            </p>
          </div>
        </CardContent>
      </Card>
    </MockFrame>
  );
}
