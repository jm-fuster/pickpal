import { IdeaSheetExample } from "@/components/landing/IdeaExampleCard";
import { MockFrame } from "@/components/landing/MockFrame";
import { beat, reveal } from "@/components/landing/motion";
import { HistoryCard } from "@/components/landing/mocks/GivenMock";
import { cn } from "@/lib/utils";

const LABEL =
  "Ejemplo del año siguiente: con el historial de Marta delante, en el que la maceta le encantó y la vela aromática no, PickPal propone un juego de tazas de cerámica para su rincón del café.";

/**
 * Capítulo 4, al año siguiente: el historial que dejó el capítulo 3, ya
 * quieto, y debajo una idea de la tanda nueva, abierta en su hoja, que es
 * donde la app dice por qué encaja. Es lo que distingue a PickPal de una
 * lista de ideas. Una debajo de otra: lado a lado, el historial (dos filas)
 * dejaba un hueco junto a la hoja. En el móvil el historial no se repite:
 * acaba de salir en el capítulo de arriba y la frase de la idea ya lo cita.
 */
export function NextYearMock({ className }: { className?: string }) {
  return (
    <MockFrame label={LABEL} className={cn("mt-8", className)} {...reveal()}>
      <div className="space-y-4">
        <HistoryCard className="max-md:hidden" />
        <div {...beat("settle", 400)}>
          <IdeaSheetExample />
        </div>
      </div>
    </MockFrame>
  );
}
