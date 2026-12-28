import { cva } from "class-variance-authority"

// Solo los estilos de Button, sin el componente: así un server component que
// pinta un <Link> con forma de botón no arrastra el Button de base-ui (unos
// 3,5 KB br) a la página. `ui/button` lo reexporta.
//
// Sin outline-none ni anillo propio: el foco es el contorno de la capa base
// (globals.css), como en enlaces y teselas. El borde --ring + halo ring/50 de
// shadcn se quedaba en 1,84:1 en oscuro en `default` (el borde es del color del
// relleno) y por debajo de 2:1 en `destructive` en los dos temas. La transición
// no es `transition-all` para que el contorno salga de golpe, como en un enlace,
// y no crezca desde el borde en 150 ms.
//
// Respuesta al toque (13-dic-2026): `press` (globals.css) trae la lista de
// transiciones y hunde el botón un 3 % al pulsar; antes bajaba 1 px. Cada
// variante repite su hover en `active:`, porque en táctil no hay hover. El
// primario tiene paso propio de hover y de pulsado (--primary-hover/-press),
// también para <button>: antes solo lo tenían los enlaces.
//
// Táctil (pointer-coarse; «Touch & fit», 21-oct-2026): los tamaños por defecto
// (default, lg, icon, icon-lg) crecen a 44 px. `sm` crece a 36 px con texto de
// 14 e icono de 16 (21-nov-2026: a 28 px, con su zona invisible de 44, se
// tocaba bien pero se veía diminuto) y su ::after cubre los 4 px que faltan
// hasta 44. xs, icon-xs e icon-sm se ven igual y ganan esa zona invisible de
// 44 px con un ::after, como Switch. Con ratón no cambia nada.
// `relative` va sin variante: con `pointer-coarse:relative`, tailwind-merge no
// lo quitaría frente al `absolute` de un botón posicionado (cerrar un diálogo).
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap press select-none disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-press",
        outline:
          "border-input bg-background hover:bg-muted hover:text-foreground active:bg-muted aria-expanded:bg-muted aria-expanded:text-foreground dark:bg-input/30 dark:hover:bg-input/50 dark:active:bg-input/50",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80 active:bg-secondary/80 aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ghost:
          "hover:bg-muted hover:text-foreground active:bg-muted aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50 dark:active:bg-muted/50",
        destructive:
          "bg-destructive/6 text-destructive-foreground hover:bg-destructive/12 active:bg-destructive/12 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:active:bg-destructive/30",
        link: "text-brand underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-9 gap-2 px-3 pointer-coarse:h-11 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "relative h-6 gap-1 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-2.5 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3",
        sm: "relative h-8 gap-1 pointer-coarse:h-9 pointer-coarse:gap-1.5 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-1 rounded-[min(var(--radius-md),12px)] px-3 text-[0.8rem] pointer-coarse:text-sm in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3.5 pointer-coarse:[&_svg:not([class*='size-'])]:size-4",
        lg: "h-10 gap-2 px-3 pointer-coarse:h-11 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: "size-9 pointer-coarse:size-11",
        "icon-xs":
          "relative size-6 pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "relative size-8 pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-10 pointer-coarse:size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export { buttonVariants }
