import { ListOwnerMock, ListReaderMock } from "@/components/landing/mocks/ListMock";
import { reveal } from "@/components/landing/motion";

/**
 * «Mi lista» en la landing: la de Marta por los dos lados, con lo que ve ella
 * a la izquierda, quieto, y lo que marcas tú a la derecha (cada réplica lleva
 * su lado en la etiqueta). Al final, la tuya. Sin pictograma: el titular es lo
 * más fuerte de la sección y las dos réplicas ya la ilustran; por eso es el h2
 * más grande de la página después del cierre.
 *
 * Va sobre una banda (13-dic-2026): es la frase que más dice de PickPal y
 * pesaba lo mismo que un capítulo. En claro, la arena de `muted`; en oscuro
 * `muted` es más clara que las tarjetas y las hundiría, así que la banda baja
 * el fondo un paso.
 */
export function ListSection() {
  return (
    <section aria-labelledby="lista-titulo" className="bg-muted/60 dark:bg-black/25">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <div className="max-w-3xl">
          <h2
            id="lista-titulo"
            className="text-3xl leading-tight font-medium text-balance sm:text-4xl lg:text-5xl"
          >
            Tú marcas lo que le vas a regalar. Ella no lo ve.
          </h2>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-pretty text-muted-foreground sm:text-lg">
            Si Marta te comparte su lista, marcas «Lo&nbsp;regalo&nbsp;yo» y quienes la leen ven que ya está cogido.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-2 md:items-start">
          <ListOwnerMock {...reveal("rise", 0)} />
          <ListReaderMock {...reveal("rise", 1)} />
        </div>

        <p className="mt-10 max-w-2xl text-base leading-relaxed text-pretty text-muted-foreground">
          También puedes hacer la tuya y compartirla con quien te regala, si tiene cuenta en PickPal.
        </p>
      </div>
    </section>
  );
}
