import type { ReactNode } from "react";
import { Bell, Check, Gift, Mail, Smartphone } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { LogoMark } from "@/components/ui/LogoMark";
import { MockFrame } from "@/components/landing/MockFrame";
import { beat, reveal } from "@/components/landing/motion";
import { EMAIL, OCCASION, PERSON } from "@/components/landing/sample";
import { PersonAvatar, StackCell } from "@/components/landing/mocks/parts";
import { cn } from "@/lib/utils";

// Capítulo 2a: Ajustes → Avisos (settings/page.tsx) y el correo que manda
// convex/emails.ts. La escena es la que hace quien lo activa: se enciende
// «Cumpleaños y fechas», aparecen las antelaciones con «2 semanas antes» ya
// marcada (el valor por defecto, [14]), marca «2 días antes», llegan las dos
// vías encendidas y llega el correo. El correo copia estructura y textos; los
// colores van en tokens, porque los hex del real no pasan AA (blanco sobre
// #F1704B, 2,93:1).

const LABEL =
  "Ejemplo de avisos: la campana de PickPal enseña el cumpleaños de Marta entre las próximas fechas de los próximos 30 días; en Ajustes los avisos de cumpleaños están activados para dos semanas y dos días antes, por el móvil y por correo, y el correo que llega 14 días antes trae el botón «Ideas para Marta».";

/**
 * La campana de la cabecera (NotificationBell) con su desplegable abierto:
 * «Próximas fechas», la ventana de 30 días por omisión y una fila por fecha.
 * Solo Marta, para no inventar a nadie; 14 días va en el gris de lo que no
 * corre prisa (rojo es hoy y ámbar, siete días o menos).
 */
function BellScene() {
  return (
    <div className="space-y-2">
      <div className="flex h-12 items-center justify-between rounded-xl border bg-background px-3">
        <Logo size="sm" />
        <span className="relative inline-flex size-8 items-center justify-center rounded-md bg-muted">
          <Bell className="size-4" aria-hidden />
          <span
            className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-medium text-primary-foreground"
            {...beat("pop", 150)}
          >
            1
          </span>
        </span>
      </div>
      <div className="ml-auto w-72 max-w-full overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10" {...beat("rise", 300)}>
        <div className="border-b border-border/60 px-4 py-3">
          <p className="text-sm font-medium">Próximas fechas</p>
          <p className="text-xs text-muted-foreground">Próximos 30 días</p>
        </div>
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{PERSON.name}</p>
            <p className="truncate text-xs text-muted-foreground">{OCCASION.label}</p>
          </div>
          <span className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums">14d</span>
        </div>
      </div>
    </div>
  );
}

/** Las cuatro antelaciones de Ajustes (EMAIL_LEAD_OPTIONS), en su orden. */
const LEADS: { label: string; state: "off" | "on" | "turning-on" }[] = [
  { label: "El mismo día", state: "off" },
  { label: "2 días antes", state: "turning-on" },
  { label: "1 semana antes", state: "off" },
  { label: "2 semanas antes", state: "on" },
];

const PILL = "inline-flex h-8 items-center rounded-full border px-3 text-sm";
const PILL_ON = "border-foreground bg-foreground text-background";

// Las píldoras `aria-pressed` de «¿De qué?» dibujadas en spans; la que se
// enciende funde el relleno oscuro encima de la apagada.
function LeadPill({ label, state }: (typeof LEADS)[number]) {
  if (state === "turning-on") {
    return (
      <StackCell className="shrink-0">
        <span className={cn(PILL, "border-border")}>{label}</span>
        <span className={cn(PILL, PILL_ON)} {...beat("fade", 1100)}>
          {label}
        </span>
      </StackCell>
    );
  }
  return <span className={cn(PILL, state === "on" ? PILL_ON : "border-border")}>{label}</span>;
}

// Una tarjeta de «¿Por dónde?» (ChannelTile), encendida.
function ChannelTileMock({ icon, label, detail }: { icon: ReactNode; label: string; detail?: string }) {
  return (
    <div className="relative flex min-h-19 flex-col items-start gap-1.5 rounded-xl border-[1.5px] border-primary bg-muted p-3 text-sm font-medium">
      <span className="absolute top-2.5 right-2.5 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground">
        <Check className="size-3" strokeWidth={3} />
      </span>
      <span className="[&_svg]:size-5">{icon}</span>
      {label}
      {detail && <span className="text-xs font-normal text-muted-foreground">{detail}</span>}
    </div>
  );
}

const [footerBefore, footerAfter] = EMAIL.footer.split("ajustes");

export function RemindersMock({ className }: { className?: string }) {
  return (
    <MockFrame label={LABEL} className={cn("mt-8", className)} {...reveal()}>
      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        <div className="space-y-4">
          <BellScene />
          {/* Ajustes · Avisos, como en settings/page.tsx desde el 12-dic-2026.
              Sin «Listas compartidas», que no es de este capítulo. */}
          <div className="space-y-3 rounded-xl border bg-background p-5">
            <p className="text-sm font-medium">Avisos</p>
            <div>
              <p className="text-xs font-medium text-muted-foreground">¿De qué?</p>
              <div className="flex min-h-11 items-center justify-between gap-4">
                <p className="text-sm leading-none font-medium">Cumpleaños y fechas</p>
                {/* El Switch encendido. Apagado debajo (bg-input, disco a la
                    izquierda); el verde se funde y el disco se desliza. */}
                <span className="relative inline-flex h-5 w-8 shrink-0 items-center rounded-full border border-transparent bg-input">
                  <span className="absolute -inset-px rounded-full bg-primary" {...beat("fade", 400)} />
                  <span
                    className="relative block size-4 translate-x-[calc(100%-2px)] rounded-full bg-primary-foreground"
                    {...beat("slide", 400)}
                  />
                </span>
              </div>
              <div className="flex flex-wrap gap-2" {...beat("rise", 600)}>
                {LEADS.map((lead) => (
                  <LeadPill key={lead.label} {...lead} />
                ))}
              </div>
            </div>
            <div className="space-y-2 border-t pt-3" {...beat("rise", 800)}>
              <p className="text-xs font-medium text-muted-foreground">¿Por dónde?</p>
              <div className="grid grid-cols-2 gap-2">
                <ChannelTileMock icon={<Smartphone />} label="Este móvil" />
                <ChannelTileMock icon={<Mail />} label="Correo" />
              </div>
            </div>
          </div>
        </div>

        {/* El correo del día 14. Sin la fecha («· 12/11») junto a la cuenta atrás. */}
        <div {...beat("rise", 1300)}>
          <p className="mb-2 text-xs text-muted-foreground">Asunto: {EMAIL.subject}</p>
          <div className="overflow-hidden rounded-xl bg-card shadow-sm ring-1 ring-foreground/10">
            <div className="flex items-center gap-3 bg-primary px-5 py-4 text-primary-foreground">
              <LogoMark className="size-7" />
              <div>
                <p className="text-base font-semibold">PickPal</p>
                <p className="text-xs">Recordatorio de ocasión</p>
              </div>
            </div>
            <div className="space-y-4 p-5">
              <p className="text-sm text-muted-foreground">Tienes una ocasión próxima:</p>
              <div className="flex items-center gap-3 rounded-lg border border-border/60 bg-background px-4 py-3">
                {/* El correo real pinta el avatar como fondo de un círculo de 44 px
                    (avatarHtml en convex/emails.ts). */}
                <PersonAvatar src={PERSON.avatar} className="size-11" />
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold">{PERSON.name}</p>
                  <p className="mt-0.5 text-[13px] text-muted-foreground">{OCCASION.label}</p>
                  <p className="mt-0.5 text-xs font-semibold text-brand-secondary">{EMAIL.when}</p>
                </div>
              </div>
              <div className="pt-2 text-center">
                <span className="inline-flex h-10 items-center gap-2 rounded-lg bg-secondary px-5 text-sm font-semibold text-secondary-foreground">
                  <Gift className="size-4" />
                  {EMAIL.cta}
                </span>
              </div>
            </div>
            <p className="border-t border-border/60 px-5 py-3 text-xs leading-relaxed text-muted-foreground">
              {footerBefore}
              <span className="underline">ajustes</span>
              {footerAfter}
            </p>
          </div>
        </div>
      </div>
    </MockFrame>
  );
}
