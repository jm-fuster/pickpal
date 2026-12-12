/** Dónde se guarda si el menú lateral está contraído: «collapsed» o «expanded». */
export const SIDEBAR_KEY = "pp-sidebar";

/**
 * Antes de pintar: si la última vez se contrajo el menú lateral, marca <html>
 * con `data-sidebar="collapsed"`. Va en línea en el layout raíz, como el de la
 * pantalla de arranque, para que el menú no se pinte abierto y luego se cierre.
 */
export const SIDEBAR_SCRIPT = `try{if(localStorage.getItem("${SIDEBAR_KEY}")==="collapsed")document.documentElement.dataset.sidebar="collapsed"}catch(e){}`;
