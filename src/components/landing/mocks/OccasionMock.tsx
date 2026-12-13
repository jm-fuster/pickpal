import { ExampleTag, MockFrame } from "@/components/landing/MockFrame";
import { beat } from "@/components/landing/motion";
import { AddTile, CompactTile, OccasionCard, PersonAvatar, StackCell } from "@/components/landing/mocks/parts";
import { OCCASION, PERSON, TILES } from "@/components/landing/sample";

const LABEL =
  "Ejemplo de la ficha de Marta en PickPal: su cumpleaños es dentro de 7 días, con un presupuesto de 30 a 60 euros, y ya tienes pensadas tres cosas: una de su lista, que le regalas tú, una idea tuya y una sugerida.";

/**
 * La réplica del hero: la cabecera de la ficha de Marta y su próxima ocasión
 * (PersonHeader + OccasionPanel). La escena cuenta atrás 21 → 14 → 7 días;
 * a los 7 la tarjeta se vuelve urgente como en la app (URGENT_DAYS) y se posan
 * las tres cosas pensadas, con sus fotos. Sin la fecha («, 24 sep») que lleva
 * la línea real: junto a una cuenta atrás, una fecha absoluta se queda vieja.
 * Lo que queda, «En 21 días · 30 – 60 €», lleva el único punto medio de la
 * línea: separa el dinero, como en OccasionPanel.
 *
 * Sin los chips de ocasión de encima de la tarjeta (sí van en el capítulo 3):
 * con una sola ocasión repetirían el título, y a 360×640 bajarían «En 7 días»
 * por debajo del pliegue.
 */
export function OccasionMock({ className }: { className?: string }) {
  return (
    // La etiqueta va en la fila de la cabecera y no encima: así no empuja la
    // réplica hacia abajo (a 360×640, «En 7 días» tiene que asomar sin scroll).
    <MockFrame label={LABEL} tag={false} className={className}>
      <div {...beat("rise", 150)}>
        <div className="mb-4 flex items-center gap-3">
          <PersonAvatar src={PERSON.avatar} className="size-10 ring-1 ring-border" />
          <div className="min-w-0">
            <p className="font-heading text-xl leading-tight font-medium">{PERSON.name}</p>
            <p className="text-sm text-muted-foreground">{PERSON.relationship}</p>
          </div>
          <ExampleTag className="ml-auto" />
        </div>
        <OccasionCard
          title={OCCASION.label}
          titleBeat={beat("grow", 2100, 300)}
          urgentBeat={beat("fade", 2100, 300)}
          meta={
            <>
              <StackCell>
                <span className="opacity-0" {...beat("blink", 300, 900)}>
                  En 21 días
                </span>
                <span className="opacity-0" {...beat("pass", 1200, 900)}>
                  En 14 días
                </span>
                <span className="font-medium text-foreground" {...beat("swap-in", 2100)}>
                  En 7 días
                </span>
              </StackCell>
              {` · ${OCCASION.budget}`}
            </>
          }
        >
          {TILES.map((tile, i) => (
            // Las fotos del hero no esperan: están en la primera pantalla.
            <CompactTile key={tile.title} spec={tile} eager {...beat("settle", 2500 + i * 120)} />
          ))}
          <AddTile {...beat("fade", 2500 + TILES.length * 120)} />
        </OccasionCard>
      </div>
    </MockFrame>
  );
}
