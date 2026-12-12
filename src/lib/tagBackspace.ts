/**
 * Borrar con el campo vacío quita la última etiqueta (gustos, marcas). Pero
 * si se deja pulsada la tecla de borrar, el teclado repite la pulsación y,
 * al acabarse el texto, seguía quitando etiquetas guardadas una tras otra.
 *
 * Solo cuenta una pulsación nueva, y tienen que cumplirse las tres cosas:
 * - que se haya soltado la tecla desde la anterior (`keyup`);
 * - que el navegador no la marque como repetición (`repeat`);
 * - que no llegue pegada a la anterior: el teclado del iPhone no marca
 *   `repeat` al mantener pulsado y repite cada ~100 ms.
 *
 * Hay que pasarle TODAS las pulsaciones de borrar, también las que borran
 * texto, para que la que vacía el campo cuente como «la anterior».
 */
export const FRESH_PRESS_GAP_MS = 350;

export type BackspacePress = { repeat: boolean; timeStamp: number };

export function createBackspaceGuard(gapMs: number = FRESH_PRESS_GAP_MS) {
  let last = Number.NEGATIVE_INFINITY;
  let released = true;
  return {
    /** Apunta la pulsación y dice si es nueva (no una repetición). */
    press({ repeat, timeStamp }: BackspacePress): boolean {
      const fresh = released && !repeat && timeStamp - last >= gapMs;
      last = timeStamp;
      released = false;
      return fresh;
    },
    /** La tecla se soltó. */
    release(): void {
      released = true;
    },
  };
}
