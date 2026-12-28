"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "convex/react";
import { Check, Mail, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import { userErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import {
  browserLabel,
  currentPushSubscription,
  ensureRegistration,
  pushSupported,
  failureMessage,
  subscribeThisDevice,
} from "@/lib/push";

/**
 * «¿Por dónde?» de Ajustes → Avisos (12-dic-2026): una tarjeta por vía, con
 * icono y un círculo con la marca. Las vías van en tarjetas y no en
 * interruptores para que se lean distinto de «¿De qué?», que sí son
 * interruptores: lo de arriba es qué avisa, esto es por dónde llega.
 */
export function ChannelTile({
  icon,
  label,
  detail,
  detailTone = "muted",
  pressed,
  unavailable = false,
  busy = false,
  onToggle,
}: {
  icon: ReactNode;
  label: string;
  detail?: string;
  detailTone?: "muted" | "error";
  pressed: boolean;
  /** No se puede en este navegador: la tarjeta se ve apagada y explica por qué. */
  unavailable?: boolean;
  busy?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={unavailable || busy}
      onClick={onToggle}
      className={cn(
        "relative flex min-h-19 flex-col items-start gap-1.5 rounded-xl border-[1.5px] p-3 text-left text-sm font-medium press press-soft pointer-coarse:text-base",
        pressed ? "border-primary bg-muted" : "border-border hover:border-input",
        unavailable && "border-dashed text-muted-foreground hover:border-border",
        busy && "cursor-wait",
      )}
    >
      {!unavailable && (
        <span
          aria-hidden
          className={cn(
            "absolute top-2.5 right-2.5 grid size-5 place-items-center rounded-full border-[1.5px] pointer-coarse:size-[22px]",
            pressed ? "border-primary bg-primary text-primary-foreground" : "border-input",
          )}
        >
          {pressed && <Check className="size-3" strokeWidth={3} />}
        </span>
      )}
      <span aria-hidden className="[&_svg]:size-5">
        {icon}
      </span>
      {label}
      {detail && (
        <span
          className={cn(
            "text-xs font-normal [overflow-wrap:anywhere]",
            // Este aviso sale con la tarjeta marcada, o sea sobre `bg-muted`: ahí
            // el rojo de los errores no llega a 4,5:1.
            detailTone === "error" ? "text-destructive-foreground" : "text-muted-foreground",
          )}
        >
          {detail}
        </span>
      )}
    </button>
  );
}

export function EmailChannelTile({
  email,
  on,
  onToggle,
}: {
  email: string | null | undefined;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <ChannelTile
      icon={<Mail />}
      label="Correo"
      detail={email ?? (on ? "Verifica tu email en tu cuenta" : undefined)}
      detailTone={email ? "muted" : "error"}
      pressed={on}
      onToggle={onToggle}
    />
  );
}

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches;

/**
 * «Este móvil»: es de cada navegador, no de la cuenta. Al encenderla, el
 * navegador pide permiso. Si no puede (un iPhone sin la app en la pantalla de
 * inicio, un navegador sin push), la tarjeta sale apagada con el motivo: antes
 * desaparecía y no se sabía por qué. Si falla al activarse, deja una línea en
 * el log de Convex (`push.reportSubscribeFailure`): el fallo pasa en el
 * navegador y, si no, no queda rastro.
 *
 * `onChange` recibe si está encendida, y nada mientras aún se comprueba.
 */
export function PushChannelTile({ onChange }: { onChange?: (on: boolean) => void }) {
  const publicKey = useQuery(api.push.vapidPublicKey, {});
  const subscribe = useMutation(api.push.subscribe);
  const unsubscribe = useMutation(api.push.unsubscribe);
  const reportFailure = useMutation(api.push.reportSubscribeFailure);
  const [support, setSupport] = useState<"checking" | "yes" | "install" | "no">("checking");
  // undefined: aún se está mirando si este navegador tiene suscripción.
  const [endpoint, setEndpoint] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const registered = useQuery(api.push.isSubscribed, endpoint ? { endpoint } : "skip");
  const on = !!endpoint && registered === true;
  const known = endpoint === null || (endpoint !== undefined && registered !== undefined);

  useEffect(() => {
    if (!pushSupported()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSupport(isIOS() && !isInstalled() ? "install" : "no");
      setEndpoint(null);
      return;
    }
    setSupport("yes");
    currentPushSubscription().then(
      (s) => setEndpoint(s?.endpoint ?? null),
      () => setEndpoint(null),
    );
    // Que el service worker esté activo antes de tocar la tarjeta.
    ensureRegistration().catch(() => {});
  }, []);

  useEffect(() => {
    if (known) onChange?.(on);
  }, [on, known, onChange]);

  const unavailable = support === "install" || support === "no" || publicKey === null;
  const detail =
    support === "install"
      ? "Añade PickPal a tu pantalla de inicio"
      : unavailable
        ? "No disponible en este navegador"
        : undefined;

  const report = (step: "register" | "subscribe" | "keys" | "save", error: string) =>
    reportFailure({ step, error, browser: browserLabel() }).catch(() => {});

  const turnOn = async (key: string) => {
    const result = await subscribeThisDevice(key);
    if (result.ok) {
      try {
        await subscribe(result.keys);
        setEndpoint(result.keys.endpoint);
      } catch (err) {
        report("save", err instanceof Error ? err.message : String(err));
        toast.error(userErrorMessage(err, "No se pudieron activar. Inténtalo de nuevo."));
      }
      return;
    }
    if (result.reason === "dismissed") return;
    if (result.reason === "denied") {
      toast.error("Avisos bloqueados para PickPal. Actívalos en los ajustes.");
      return;
    }
    report(result.step, result.error);
    toast.error(failureMessage(result.step, result.error), { duration: 10_000 });
  };

  const toggle = async () => {
    if (!publicKey) return;
    setBusy(true);
    try {
      if (!on) {
        await turnOn(publicKey);
      } else if (endpoint) {
        await unsubscribe({ endpoint });
        const sub = await currentPushSubscription();
        await sub?.unsubscribe();
        setEndpoint(null);
      }
    } catch (err) {
      toast.error(userErrorMessage(err, "No se pudo cambiar"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ChannelTile
      icon={<Smartphone />}
      label="Este móvil"
      detail={detail}
      pressed={on}
      unavailable={unavailable}
      busy={busy || support === "checking" || publicKey === undefined || !known}
      onToggle={toggle}
    />
  );
}
