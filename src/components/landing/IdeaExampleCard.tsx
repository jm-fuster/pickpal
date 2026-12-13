import { Lightbulb } from "lucide-react";
import { badgeVariants } from "@/components/ui/badge";
import { Photo } from "@/components/landing/mocks/parts";
import { NEXT_YEAR_IDEA, OCCASION, type ExampleIdea } from "@/components/landing/sample";
import { cn } from "@/lib/utils";

// La tesela de una idea generada (GiftRecommendationCard, desde el 12-dic-2026):
// foto, título y precio. No es una réplica inerte: es texto de verdad, que se
// lee y se anuncia. Sin h3 (la real lo lleva): seis teselas colgarían del
// árbol de títulos de la página. Sin guardar ni descartar, que aquí no harían
// nada, y sin recorte de líneas: el texto real no se corta a medias.

// El formato de la tesela real, con su espacio fino antes del euro.
const formatRange = (min: number, max: number) => (min === max ? `${min} €` : `${min}–${max} €`);

export function IdeaExampleCard({ idea }: { idea: ExampleIdea }) {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-border/60 bg-card">
      <Photo src={idea.photo} className="h-24 w-full sm:h-28" />
      <div className="flex flex-1 flex-col gap-1 p-3 pt-2">
        <p className="font-sans text-[0.9375rem] leading-snug font-medium text-pretty sm:text-base">{idea.title}</p>
        <p className="mt-auto pt-1 text-sm text-muted-foreground">{formatRange(idea.min, idea.max)}</p>
      </div>
    </div>
  );
}

/**
 * La hoja de una idea, que es donde la app cuenta el porqué: foto, de dónde
 * viene y para qué ocasión, título, precio, la frase y sus etiquetas. Va
 * dentro de un MockFrame. Desvíos asumidos: sin tiendas ni botones, que aquí
 * no llevan a nada, y con la foto al lado desde 32rem, porque en la página no
 * es un panel estrecho.
 */
export function IdeaSheetExample({ className }: { className?: string }) {
  const idea = NEXT_YEAR_IDEA;
  return (
    <div className={cn("@container rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/10", className)}>
      <div className="flex flex-col gap-4 @lg:flex-row @lg:items-stretch @lg:gap-5">
        <Photo src={idea.photo} className="h-32 w-full shrink-0 rounded-xl @lg:h-auto @lg:min-h-44 @lg:w-2/5" />
        <div className="min-w-0 @lg:py-1">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1 font-medium">
              <Lightbulb className="size-3 shrink-0" />
              Sugerencia
            </span>
            <span className="truncate">· {OCCASION.label}</span>
          </p>
          <p className="mt-2 font-heading text-xl leading-tight font-semibold text-pretty">{idea.title}</p>
          <p className="mt-1 text-base">{formatRange(idea.min, idea.max)}</p>
          <p className="mt-3 text-sm leading-relaxed text-pretty text-muted-foreground">{idea.description}</p>
          <div className="mt-3 flex flex-wrap gap-1">
            {idea.tags.map((tag) => (
              <span key={tag} className={cn(badgeVariants({ variant: "outline" }), "text-xs text-muted-foreground")}>
                {tag}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
