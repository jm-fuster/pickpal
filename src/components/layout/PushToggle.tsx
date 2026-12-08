"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { userErrorMessage } from "@/lib/errors";
import { currentPushSubscription, pushSupported, subscribeThisDevice } from "@/lib/push";

/**
 * «En este móvil»: el interruptor es de cada navegador, no de la cuenta. Al
 * encenderlo, el navegador pide permiso; si no puede (iOS sin instalar la app,
 * por ejemplo), el interruptor no aparece.
 */
export function PushToggle({ onChange }: { onChange?: (on: boolean) => void }) {
  const publicKey = useQuery(api.push.vapidPublicKey, {});
  const subscribe = useMutation(api.push.subscribe);
  const unsubscribe = useMutation(api.push.unsubscribe);
  const requestTest = useMutation(api.push.requestTest);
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
  }, []);

  useEffect(() => {
    if (endpoint === null || registered !== undefined) onChange?.(on);
  }, [on, endpoint, registered, onChange]);

  if (!supported || !publicKey) return null;

  const toggle = async (checked: boolean) => {
    setBusy(true);
    try {
      if (checked) {
        const keys = await subscribeThisDevice(publicKey);
        if (!keys) {
          toast.error("Este móvil no tiene permiso para avisos. Actívalo en sus ajustes.");
          return;
        }
        await subscribe(keys);
        setEndpoint(keys.endpoint);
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
      <div className="flex items-center gap-2">
        {on && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              requestTest().then(
                () => toast.success("Enviado"),
                (err) => toast.error(userErrorMessage(err, "No se pudo enviar")),
              )
            }
          >
            Probar
          </Button>
        )}
        <Switch id="push-toggle" checked={on} disabled={busy} onCheckedChange={toggle} />
      </div>
    </div>
  );
}
