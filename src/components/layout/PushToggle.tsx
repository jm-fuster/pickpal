"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { userErrorMessage } from "@/lib/errors";
import {
  browserLabel,
  currentPushSubscription,
  ensureRegistration,
  pushSupported,
  subscribeThisDevice,
} from "@/lib/push";

/**
 * «En este móvil»: el interruptor es de cada navegador, no de la cuenta. Al
 * encenderlo, el navegador pide permiso; si no puede (iOS sin instalar la app,
 * por ejemplo), el interruptor no aparece. Si falla al activarse, deja una
 * línea en el log de Convex (`push.reportSubscribeFailure`): el fallo pasa en
 * el navegador y, si no, no queda rastro.
 */
export function PushToggle({ onChange }: { onChange?: (on: boolean) => void }) {
  const publicKey = useQuery(api.push.vapidPublicKey, {});
  const subscribe = useMutation(api.push.subscribe);
  const unsubscribe = useMutation(api.push.unsubscribe);
  const reportFailure = useMutation(api.push.reportSubscribeFailure);
  const [supported, setSupported] = useState(false);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const registered = useQuery(api.push.isSubscribed, endpoint ? { endpoint } : "skip");
  const on = endpoint !== null && registered === true;

  useEffect(() => {
    if (!pushSupported()) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(true);
    currentPushSubscription().then((s) => setEndpoint(s?.endpoint ?? null), () => {});
    // Que el service worker esté activo antes de tocar el interruptor.
    ensureRegistration().catch(() => {});
  }, []);

  useEffect(() => {
    if (endpoint === null || registered !== undefined) onChange?.(on);
  }, [on, endpoint, registered, onChange]);

  if (!supported || !publicKey) return null;

  const report = (step: "register" | "subscribe" | "keys" | "save", error: string) =>
    reportFailure({ step, error, browser: browserLabel() }).catch(() => {});

  const turnOn = async () => {
    const result = await subscribeThisDevice(publicKey);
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
    toast.error(
      "brave" in navigator && result.step === "subscribe"
        ? "Brave los bloquea: en Privacidad, activa los servicios de Google para mensajería push."
        : "No se pudieron activar en este navegador.",
    );
  };

  const toggle = async (checked: boolean) => {
    setBusy(true);
    try {
      if (checked) {
        await turnOn();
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
    <div className="flex items-center justify-between gap-3">
      <Label htmlFor="push-toggle">En este móvil</Label>
      <Switch id="push-toggle" checked={on} disabled={busy} onCheckedChange={toggle} />
    </div>
  );
}
