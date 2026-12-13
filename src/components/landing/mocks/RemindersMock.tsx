import { Gift } from "lucide-react";
import { LogoMark } from "@/components/ui/LogoMark";
import { MockFrame } from "@/components/landing/MockFrame";
import { beat, reveal } from "@/components/landing/motion";
import { EMAIL, OCCASION, PERSON, PUSH } from "@/components/landing/sample";
import { FakeButton, PersonAvatar } from "@/components/landing/mocks/parts";
import { cn } from "@/lib/utils";

// Capítulo 2a: la fila de Marta en «Seres queridos» y los dos avisos del día
// 14, el del móvil (buildPushMessage, convex/pushMessage.ts) y el correo que
// manda convex/emails.ts. Hasta el 13-dic-2026 iba aquí también el panel de
// Avisos de Ajustes, con su interruptor y sus píldoras: eran cuatro pantallas
// de móvil para decir que hay avisos, y los avisos ya lo dicen. El correo
// copia estructura y textos; los colores van en tokens, porque los hex del
// real no pasan AA (blanco sobre #F1704B, 2,93:1).

const LABEL =
  "Ejemplo de avisos: Marta sale la primera en la lista de seres queridos, con su cumpleaños en 14 días y el botón «Ideas de regalo»; ese día llega un aviso al móvil, «Cumpleaños de Marta, en 14 días», y un correo con el botón «Ideas para Marta».";

/**
 * Marta en lo alto de «Seres queridos» (PersonCard): la lista va por la fecha
 * que llega antes, y mientras falten menos de cuatro meses la fila lleva el
 * botón de ideas («Regalar» en el móvil). Desvío asumido: en la app es el
 * primario; aquí va en outline, como el «Buscar ideas» del hero. Solo Marta,
 * para no inventar a nadie.
 */
function ListRowScene() {
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card p-3 shadow-sm" {...beat("rise", 150)}>
      <PersonAvatar src={PERSON.avatar} className="size-10" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-sm font-medium">{PERSON.name}</span>
          <span className="text-xs text-muted-foreground">{PERSON.relationship}</span>
        </p>
        <p className="text-xs">
          {OCCASION.label}, <span className="whitespace-nowrap">en 14 días</span>
        </p>
      </div>
      <FakeButton variant="outline" size="sm" className="shrink-0">
        <Gift />
        <span className="sm:hidden">Regalar</span>
        <span className="max-sm:hidden">Ideas de regalo</span>
      </FakeButton>
    </div>
  );
}

/** El aviso tal como llega al móvil: el nombre de la app, el título y la línea de debajo. */
function PushScene() {
  return (
    <div className="rounded-xl border bg-card p-3 shadow-sm" {...beat("rise", 700)}>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <LogoMark className="size-4" />
        PickPal
      </p>
      <p className="mt-1.5 text-sm font-medium">{PUSH.title}</p>
      <p className="text-xs text-muted-foreground">{PUSH.body}</p>
    </div>
  );
}

export function RemindersMock({ className }: { className?: string }) {
  return (
    <MockFrame label={LABEL} className={cn("mt-8", className)} {...reveal()}>
      <div className="grid gap-4 md:grid-cols-2 md:items-center">
        <div className="space-y-4">
          <ListRowScene />
          <PushScene />
        </div>

        {/* El correo del día 14. Sin la fecha («· 12/11») junto a la cuenta atrás.
            Desde md: en el móvil basta el aviso del propio móvil, y el correo
            eran 450 px más en el capítulo más largo. */}
        <div className="max-md:hidden" {...beat("rise", 1250)}>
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
            {/* Los trozos impares del pie son sus dos enlaces. */}
            <p className="border-t border-border/60 px-5 py-3 text-xs leading-relaxed text-muted-foreground">
              {EMAIL.footer.map((part, i) =>
                i % 2 === 1 ? (
                  <span key={part} className="underline">
                    {part}
                  </span>
                ) : (
                  part
                ),
              )}
            </p>
          </div>
        </div>
      </div>
    </MockFrame>
  );
}
