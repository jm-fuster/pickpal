"use client";

import { useState } from "react";
import { Bookmark, ExternalLink, Tags, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { DetailSheetFrame } from "@/components/lista/ListParts";
import { OriginLabel } from "@/components/people/ideaParts";
import { cn } from "@/lib/utils";
import { matchFavoriteBrands } from "@/lib/brands";
import { BrandStoreLink } from "@/components/gifts/BrandStoreLink";
import {
  ALL_STORES,
  STORE_ICONS,
  STORE_LABELS,
  generateCompareUrl,
  generateStoreSearchUrl,
  pickEffectiveStores,
  type StoreId,
} from "@/lib/stores";
import { resolveGiftImage } from "@/lib/giftImages";
import type { GiftRecommendation, GiftType } from "@/lib/gifts";
import { ideaKindOf } from "@/lib/giftCatalog";

const formatRange = (min: number, max: number) =>
  Math.round(min) === Math.round(max)
    ? `${Math.round(min)} €`
    : `${Math.round(min)}–${Math.round(max)} €`;

const generateGoogleUrl = (query: string) =>
  `https://www.google.com/search?q=${encodeURIComponent(query)}`;

// Eyebrow que rotula cada grupo de botones de compra en la hoja. Solo aparece
// cuando hay botón de marca, para que se distinga de dónde sale cada enlace: la
// tienda oficial de la marca (que añadió en la ficha de la persona) o las
// tiendas que eligió en Ajustes.
const STORE_SECTION_LABEL_CLASS = "text-xs font-medium text-muted-foreground";

// La tesela, como las de «Lo que tienes pensado» en la ficha (OccasionPanel).
const TILE =
  "relative flex h-full flex-col overflow-hidden rounded-xl border border-border/60 bg-card press-card hover:border-input hover:bg-muted/30 has-[[data-press]:active]:border-input has-[[data-press]:active]:bg-muted/50";

// Guardar (marcador) y «No me interesa» (X): fantasmas, sin relleno en reposo.
// Hasta el 2-nov-2026 eran pulgares, el gesto de puntuar a un chatbot, que se
// leía como «valora esta idea» y no como «guárdala». Con ratón, 22 px; en táctil, 36
// con un ::after de 44 (-inset-1).
const ICON_ACTION =
  "relative z-10 inline-flex items-center justify-center rounded-full p-1 text-muted-foreground hover:bg-muted/60 active:bg-muted/60 press pointer-coarse:size-9 pointer-coarse:p-0 pointer-coarse:after:absolute pointer-coarse:after:-inset-1";

interface GiftRecommendationCardProps {
  idea: GiftRecommendation;
  index?: number;
  giftType?: GiftType;
  favoriteStores?: StoreId[];
  favoriteBrands?: string[];
  saved?: boolean;
  /** «Ya guardada en Navidad» cuando la idea ya está guardada en otra ocasión. */
  savedElsewhere?: string;
  onSave?: () => void;
  /**
   * Volver a tocar el marcador la quita de la ficha. Sin él, la guardada no se
   * suelta desde aquí: lo está en otra ocasión y el generador no la toca
   * (decisión 14 de docs/encargo-ocasiones.md).
   */
  onUnsave?: () => void;
  onDiscard?: () => void;
  /** `data-flip` de useFlip: la rejilla cierra el hueco al descartar. */
  flipKey?: string;
  /** La ocasión de la tanda, para «Sugerencia · Reyes» en la hoja. */
  occasionLabel?: string;
}

export function GiftRecommendationCard({
  idea,
  index = 0,
  giftType = "fisica",
  favoriteStores,
  favoriteBrands,
  saved = false,
  savedElsewhere,
  onSave,
  onUnsave,
  onDiscard,
  flipKey,
  occasionLabel,
}: GiftRecommendationCardProps) {
  // El marcador cae como la cinta de una libreta cuando la idea pasa a
  // guardada, no cuando llega ya guardada: se compara con el render anterior.
  const [prevSaved, setPrevSaved] = useState(saved);
  const [justSaved, setJustSaved] = useState(false);
  if (saved !== prevSaved) {
    setPrevSaved(saved);
    setJustSaved(saved);
  }

  // El tipo es de cada idea, no de la tanda. Hasta el 3-nov-2026 se miraba el
  // de la tanda, y en «Sorpréndeme» los productos salían con «Buscar» en Google
  // y sin tiendas.
  const kind = ideaKindOf(idea, giftType);
  const isPhysical = kind === "fisica";
  const [open, setOpen] = useState(false);

  // Cierra el círculo: si la IA usó de verdad una marca favorita, la card lo
  // muestra (heurística sobre el texto que ya devolvió, sin pedirle nada extra).
  const matchedBrands = matchFavoriteBrands(idea, favoriteBrands);

  // En la hoja, marca(s) favorita(s) y categorías, con tope total de 3.
  const categoryTags = Array.isArray(idea.category)
    ? idea.category
    : (idea.category as unknown as string).split(" · ");
  const visibleCategoryTags = categoryTags.slice(
    0,
    Math.max(0, 3 - matchedBrands.length),
  );

  const userFavorites =
    favoriteStores && favoriteStores.length > 0
      ? ALL_STORES.filter((s) => favoriteStores.includes(s))
      : [...ALL_STORES];

  const { stores: storesToRender, noneFit } = pickEffectiveStores(
    userFavorites,
    idea.suggestedStores ?? undefined,
  );

  const nonPhysicalLabel = kind === "tiempo-juntos" ? "Ideas" : "Buscar";

  const visual = resolveGiftImage(idea.imageKey, kind);
  const VisualIcon = visual.icon;
  // Foto de stock rota (CDN caducado, red): cae a la cabecera de icono.
  const [photoFailed, setPhotoFailed] = useState(false);
  const photo = !photoFailed && idea.image?.url ? idea.image : null;
  const price = formatRange(idea.priceMinEuros, idea.priceMaxEuros);

  // La foto de stock (Pexels) o, sin ella o si falla, tinte plano con el icono
  // del catálogo (imageKey). Ilustrativa de la categoría, no del producto:
  // decorativa para lectores, el título ya lo nombra.
  const visualBox = (className: string, iconSize: string) =>
    photo ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photo.url}
        alt=""
        aria-hidden
        loading="lazy"
        onError={() => setPhotoFailed(true)}
        className={cn("bg-muted/40 object-cover", className)}
      />
    ) : (
      <div aria-hidden className={cn("flex items-center justify-center", visual.container, className)}>
        <VisualIcon className={cn(iconSize, visual.iconClass)} strokeWidth={1.5} />
      </div>
    );

  const searchLink = (store: StoreId) =>
    generateStoreSearchUrl(
      store,
      idea.amazonQuery,
      { minEuros: idea.priceMinEuros, maxEuros: idea.priceMaxEuros },
      { byRating: true },
    );

  return (
    <>
      {/* La tesela de la ficha (12-dic-2026): foto, título, precio y, para
          decidir sin abrirla, guardar y descartar. Todo lo demás (por qué,
          categorías, tiendas) está en su hoja: con las tiendas a la vista cada
          tarjeta medía unos 680 px y en el panel se veían dos. */}
      <article
        data-flip={flipKey}
        aria-label={idea.title}
        className={cn(
          TILE,
          "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500 motion-safe:ease-(--ease-paper) motion-safe:fill-mode-both",
        )}
        style={{ animationDelay: `${index * 60}ms` }}
      >
        {visualBox("h-24 w-full @2xl:h-28", "size-8")}
        <div className="flex flex-1 flex-col gap-1 p-3 pt-2">
          {/* El título es el botón que abre la hoja, y su after: cubre la tesela
              entera. El recorte va en el span: un botón no se deja recortar por
              líneas. */}
          <h3 className="font-sans text-base leading-snug font-medium">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-haspopup="dialog"
              data-press
              className="block w-full text-left outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
            >
              <span className="line-clamp-2">{idea.title}</span>
            </button>
          </h3>
          {savedElsewhere && <p className="text-xs text-muted-foreground">{savedElsewhere}</p>}
          {/* Si el precio y los dos botones no caben en una tesela estrecha, los
              botones bajan a su línea, a la derecha. */}
          <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-1">
            <p className="text-sm text-muted-foreground">{price}</p>
            {(onSave || onDiscard) && (
              // En táctil, 36 px separados 8, con zona de toque de 44 (::after):
              // con 22 px a 4 de distancia era fácil dar a «No me interesa».
              <div className="ml-auto flex shrink-0 gap-1 pointer-coarse:gap-2">
                {onSave && (
                  // Un interruptor: el nombre dice qué es y no cambia; el estado
                  // lo da aria-pressed (si cambiaba, el lector lo decía dos
                  // veces). Guardada en otra ocasión, se queda puesta.
                  <button
                    type="button"
                    onClick={saved ? onUnsave : onSave}
                    aria-disabled={saved && !onUnsave ? true : undefined}
                    aria-label="Guardar idea"
                    aria-pressed={saved}
                    title={!saved ? "Guardar idea" : onUnsave ? "Quitar de la ficha" : "Se quita desde su ficha"}
                    className={cn(
                      ICON_ACTION,
                      "hover:text-foreground aria-disabled:cursor-default aria-disabled:hover:bg-transparent",
                      saved && "text-foreground",
                    )}
                  >
                    <Bookmark
                      className={cn(
                        "size-3.5 origin-top pointer-coarse:size-4",
                        justSaved && "motion-safe:animate-ribbon",
                      )}
                      aria-hidden
                      fill={saved ? "currentColor" : "none"}
                      onAnimationEnd={() => setJustSaved(false)}
                    />
                  </button>
                )}
                {onDiscard && (
                  <button
                    type="button"
                    onClick={onDiscard}
                    aria-label="No me interesa"
                    title="No me interesa"
                    className={cn(ICON_ACTION, "hover:text-destructive")}
                  >
                    <X className="size-3.5 pointer-coarse:size-4" aria-hidden />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </article>

      {/* La hoja, con el marco de la de la ficha y la de una lista: por la
          derecha en escritorio y desde abajo en el móvil. */}
      <DetailSheetFrame open={open} onOpenChange={setOpen}>
        {visualBox("h-40 w-full shrink-0 rounded-xl", "size-12")}
        <p className="mt-4 flex min-h-8 min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <OriginLabel origin="suggested" />
          {occasionLabel && <span className="truncate">· {occasionLabel}</span>}
        </p>
        <SheetTitle className="mt-1 text-xl leading-tight font-semibold">{idea.title}</SheetTitle>
        <p className="mt-1 text-base">{price}</p>
        {idea.description ? (
          <SheetDescription className="mt-3">{idea.description}</SheetDescription>
        ) : (
          <SheetDescription className="sr-only">{idea.title}</SheetDescription>
        )}
        {(matchedBrands.length > 0 || visibleCategoryTags.length > 0) && (
          <div className="mt-3 flex flex-wrap gap-1">
            {matchedBrands.map((brand) => (
              <Badge
                key={`brand-${brand}`}
                variant="outline"
                className="gap-1 border-secondary/40 text-xs text-brand-secondary"
              >
                <Tags className="size-3" aria-hidden />
                <span className="sr-only">Marca favorita: </span>
                <span className="min-w-0 truncate">{brand}</span>
              </Badge>
            ))}
            {visibleCategoryTags.map((tag) => (
              <Badge key={tag} variant="outline" className="text-xs text-muted-foreground">
                {tag}
              </Badge>
            ))}
          </div>
        )}

        <div className="mt-5 space-y-3">
          {idea.amazonQuery &&
            (isPhysical ? (
              <>
                {/* Marcas favoritas: primero y a todo el ancho, porque muchas no
                    están en los marketplaces. Con marca, cada grupo lleva su
                    rótulo; sin ella, no se rotula nada. */}
                {matchedBrands.length > 0 && (
                  <div className="space-y-2">
                    <p className={STORE_SECTION_LABEL_CLASS}>Tienda de marca</p>
                    {matchedBrands.map((brand) => (
                      <BrandStoreLink
                        key={`brand-${brand}`}
                        brand={brand}
                        query={idea.amazonQuery}
                        title={idea.title}
                        matchedBrandStores={idea.matchedBrandStores}
                        className="w-full pointer-coarse:h-11"
                      />
                    ))}
                  </div>
                )}
                {!noneFit && storesToRender.length > 0 && (
                  <div className="space-y-2">
                    {matchedBrands.length > 0 && <p className={STORE_SECTION_LABEL_CLASS}>Buscar en tiendas</p>}
                    {/* Las tiendas de dos en dos con su logo y su nombre, como
                        en la hoja de una idea guardada (IdeaStores). */}
                    <div className="grid grid-cols-2 gap-2">
                      {storesToRender.map((store) => (
                        <a
                          key={store}
                          href={searchLink(store)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Buscar ${idea.title} en ${STORE_LABELS[store]} (abre en una pestaña nueva)`}
                          className="flex h-10 min-w-0 items-center gap-2 rounded-lg border border-border/70 bg-background px-3 text-sm font-medium press hover:bg-muted active:bg-muted pointer-coarse:h-11"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={STORE_ICONS[store]} alt="" aria-hidden className="size-4 shrink-0 rounded-sm bg-white object-contain p-px" />
                          <span className="truncate">{STORE_LABELS[store]}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
                {/* Ninguna de sus tiendas lo vende, o para comparar con otras:
                    idealo, como «Otras tiendas» en la lista de otra persona. */}
                <a
                  href={generateCompareUrl(idea.amazonQuery)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Comparar precios de ${idea.title} en idealo.es (abre en una pestaña nueva)`}
                  className="touch-target inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
                >
                  Comparar precios en idealo
                  <ExternalLink className="size-3.5 shrink-0" aria-hidden />
                </a>
              </>
            ) : (
              <a
                href={generateGoogleUrl(idea.amazonQuery)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${nonPhysicalLabel}: ${idea.title} (abre en una pestaña nueva)`}
                className={cn(buttonVariants({ size: "lg", variant: "outline" }), "w-full")}
              >
                {nonPhysicalLabel}
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            ))}

          {/* Lo mismo que en la tesela, pero con palabras. */}
          {(onSave || onDiscard) && (
            <div className="flex gap-2 pt-2">
              {onSave &&
                (!saved ? (
                  <Button size="lg" className="flex-1" onClick={onSave}>
                    <Bookmark aria-hidden />
                    Guardar idea
                  </Button>
                ) : onUnsave ? (
                  <Button size="lg" variant="outline" className="flex-1" onClick={onUnsave}>
                    <Bookmark aria-hidden fill="currentColor" />
                    Quitar de la ficha
                  </Button>
                ) : (
                  <p className="flex min-h-10 flex-1 items-center text-sm text-muted-foreground">
                    {savedElsewhere ?? "Ya guardada"}
                  </p>
                ))}
              {onDiscard && (
                <Button
                  size="icon-lg"
                  variant="outline"
                  aria-label="No me interesa"
                  title="No me interesa"
                  onClick={() => {
                    setOpen(false);
                    onDiscard();
                  }}
                >
                  <X aria-hidden />
                </Button>
              )}
            </div>
          )}
        </div>
      </DetailSheetFrame>
    </>
  );
}
