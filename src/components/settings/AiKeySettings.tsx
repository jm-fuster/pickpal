"use client";

import { useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import { ArrowUpRight, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import {
  AI_PROVIDERS,
  MICROS_PER_USD,
  findModel,
  findProvider,
  type AiProviderId,
} from "../../../convex/aiModels";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { userErrorMessage } from "@/lib/errors";

const usd = (micros: number) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: "USD" }).format(micros / MICROS_PER_USD);

const shortDate = (ms: number) =>
  new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric" }).format(ms);

/** "12,5" o "12.5" → 12.5; vacío → null (sin tope); otra cosa → NaN. */
function parseLimit(raw: string): number | null {
  const t = raw.trim().replace(",", ".");
  if (t === "") return null;
  return /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : Number.NaN;
}

const limitText = (micros: number | null) =>
  micros === null ? "" : String(micros / MICROS_PER_USD).replace(".", ",");

/**
 * Ajustes → Inteligencia artificial. La clave se manda una sola vez a
 * `/api/ai-key`, que la comprueba y la guarda cifrada; de vuelta solo llegan
 * el proveedor, el modelo y los cuatro últimos caracteres (`api.aiKeys.getMine`).
 */
export function AiKeySettings() {
  const { isLoaded, isSignedIn } = useAuth();
  const mine = useQuery(api.aiKeys.getMine, isLoaded && isSignedIn ? {} : "skip");
  const setModel = useMutation(api.aiKeys.setModel);
  const setLimits = useMutation(api.aiKeys.setLimits);
  const resetTotal = useMutation(api.aiKeys.resetTotal);
  const remove = useMutation(api.aiKeys.remove);

  const [editing, setEditing] = useState(false);
  const [provider, setProvider] = useState<AiProviderId>("anthropic");
  const [model, setModelDraft] = useState(findProvider("anthropic")!.models[0].id);
  const [apiKey, setApiKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [resetting, setResetting] = useState(false);
  // Quitar la clave y poner el total a cero no se deshacen: se confirman.
  const [confirming, setConfirming] = useState<"remove" | "reset" | null>(null);

  const [monthly, setMonthly] = useState("");
  const [total, setTotal] = useState("");
  const [savingLimits, setSavingLimits] = useState(false);

  // Los topes guardados rellenan los campos al cargar o al cambiar en otro
  // sitio (ajuste de estado durante el render, sin efecto).
  const savedMonthly = mine?.monthlyLimitMicros ?? null;
  const savedTotal = mine?.totalLimitMicros ?? null;
  const savedLimits = `${savedMonthly}|${savedTotal}`;
  const [syncedLimits, setSyncedLimits] = useState("null|null");
  if (syncedLimits !== savedLimits) {
    setSyncedLimits(savedLimits);
    setMonthly(limitText(savedMonthly));
    setTotal(limitText(savedTotal));
  }

  if (mine === undefined) return null;

  const providerInfo = findProvider(provider)!;
  const showForm = mine === null || editing;

  const pickProvider = (next: AiProviderId) => {
    setProvider(next);
    setModelDraft(findProvider(next)!.models[0].id);
  };

  const startEditing = () => {
    if (mine) {
      setProvider(mine.provider);
      setModelDraft(mine.model);
    }
    setApiKey("");
    setEditing(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/ai-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, model, apiKey }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: unknown };
      if (!res.ok) {
        toast.error(typeof data.error === "string" ? data.error : "No se pudo guardar la clave.");
        return;
      }
      setApiKey("");
      setEditing(false);
      toast.success(`Clave guardada. Las ideas saldrán de ${providerInfo.label}.`);
    } catch {
      toast.error("No se pudo guardar la clave.");
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    setRemoving(true);
    try {
      await remove({});
      setEditing(false);
      setConfirming(null);
      toast.success("Clave quitada, con sus topes y su gasto. Vuelves a la versión gratuita.");
    } catch (err) {
      toast.error(userErrorMessage(err));
    } finally {
      setRemoving(false);
    }
  };

  const handleModel = async (next: string) => {
    try {
      await setModel({ model: next });
    } catch (err) {
      toast.error(userErrorMessage(err));
    }
  };

  const handleLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    const monthlyUsd = parseLimit(monthly);
    const totalUsd = parseLimit(total);
    if (Number.isNaN(monthlyUsd) || Number.isNaN(totalUsd)) {
      toast.error("Escribe una cantidad en dólares, como 5 o 2,50 (mínimo 1). Vacío es sin tope.");
      return;
    }
    setSavingLimits(true);
    try {
      await setLimits({ monthlyLimitUsd: monthlyUsd, totalLimitUsd: totalUsd });
      toast.success("Topes guardados.");
    } catch (err) {
      toast.error(userErrorMessage(err));
    } finally {
      setSavingLimits(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      await resetTotal({});
      setConfirming(null);
      toast.success("Gasto total puesto a cero.");
    } catch (err) {
      toast.error(userErrorMessage(err));
    } finally {
      setResetting(false);
    }
  };

  const savedProvider = mine ? findProvider(mine.provider) : undefined;
  const savedModel = mine ? findModel(mine.provider, mine.model) : undefined;
  const limitsDirty = mine !== null && (monthly !== limitText(savedMonthly) || total !== limitText(savedTotal));

  return (
    <section id="ia" className="space-y-4 rounded-xl border p-5">
      <div className="space-y-1">
        <h2 className="font-sans text-sm font-medium">Inteligencia artificial</h2>
        <p className="text-xs text-muted-foreground">
          {mine
            ? "Las ideas de tus fichas salen de tu cuenta y las paga tu clave, hasta 30 tandas al día. En las fichas que te comparten se sigue usando la versión gratuita: la ficha es de quien te la comparte. Ahí el límite es de 10 tandas al día, y cuentan también las que hagas con tu clave. Si compartes una tuya, lo que escriban en ella también va a tu proveedor cuando pides ideas."
            : "Las ideas las genera Gemini con la clave de PickPal, hasta 10 tandas al día. Con tu propia clave de API eliges la IA para tus fichas, generas hasta 30 al día y pagas tú al proveedor."}
        </p>
      </div>

      {mine && savedProvider && !editing && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <KeyRound className="size-4 text-muted-foreground" aria-hidden />
            <span className="font-medium">{savedProvider.label}</span>
            <span className="text-muted-foreground">· clave …{mine.last4}</span>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ai-model-saved" className="text-xs font-medium text-muted-foreground">Modelo</Label>
            <Select value={mine.model} onValueChange={(v) => v && v !== mine.model && handleModel(v)}>
              <SelectTrigger id="ai-model-saved" size="sm" className="min-w-56">
                <span>{savedModel?.label ?? mine.model}</span>
              </SelectTrigger>
              <SelectContent>
                {savedProvider.models.map((m) => (
                  <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {savedModel && <p className="text-xs text-muted-foreground">{savedModel.hint}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={startEditing}>Cambiar clave</Button>
            <Button variant="outline" size="sm" onClick={() => setConfirming("remove")}>Quitar clave</Button>
          </div>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ai-provider" className="text-xs font-medium text-muted-foreground">Proveedor</Label>
              <Select value={provider} onValueChange={(v) => v && pickProvider(v as AiProviderId)}>
                <SelectTrigger id="ai-provider" size="sm" className="w-full">
                  <span>{providerInfo.label}</span>
                </SelectTrigger>
                <SelectContent>
                  {AI_PROVIDERS.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ai-model" className="text-xs font-medium text-muted-foreground">Modelo</Label>
              <Select value={model} onValueChange={(v) => v && setModelDraft(v)}>
                <SelectTrigger id="ai-model" size="sm" className="w-full">
                  <span>{findModel(provider, model)?.label ?? model}</span>
                </SelectTrigger>
                <SelectContent>
                  {providerInfo.models.map((m) => (
                    <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{findModel(provider, model)?.hint}</p>
          <div className="space-y-1.5">
            <Label htmlFor="ai-key" className="text-xs font-medium text-muted-foreground">Clave de API</Label>
            <Input
              id="ai-key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Pega aquí tu clave"
              maxLength={300}
            />
            <p className="text-xs text-muted-foreground">
              Sácala en{" "}
              <a
                href={providerInfo.keyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 font-medium text-foreground underline-offset-4 hover:underline"
              >
                {providerInfo.keyConsole}
                <ArrowUpRight className="size-3" aria-hidden />
              </a>
              . Tiene que ser una clave de API: la suscripción de ChatGPT, Claude o Gemini no sirve. La guardamos cifrada y
              no se vuelve a mostrar.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" pending={saving} disabled={apiKey.trim().length < 20}>
              Guardar clave
            </Button>
            {editing && (
              <Button type="button" variant="outline" size="sm" onClick={() => setEditing(false)}>
                Cancelar
              </Button>
            )}
          </div>
        </form>
      )}

      {mine && (
        <form onSubmit={handleLimits} className="space-y-3 border-t pt-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Gasto estimado</p>
            <p className="text-sm">
              Este mes: <span className="font-medium">{usd(mine.monthSpentMicros)}</span>
              {mine.monthGenerations > 0 && (
                <span className="text-muted-foreground">
                  {" "}({mine.monthGenerations} {mine.monthGenerations === 1 ? "tanda" : "tandas"})
                </span>
              )}
            </p>
            <p className="text-sm">
              Total desde el {shortDate(mine.totalSince)}: <span className="font-medium">{usd(mine.totalSpentMicros)}</span>{" "}
              <button
                type="button"
                onClick={() => setConfirming("reset")}
                className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                Poner a cero
              </button>
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ai-limit-month" className="text-xs font-medium text-muted-foreground">Tope al mes (US$)</Label>
              <Input
                id="ai-limit-month"
                inputMode="decimal"
                value={monthly}
                onChange={(e) => setMonthly(e.target.value)}
                placeholder="Sin tope"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ai-limit-total" className="text-xs font-medium text-muted-foreground">Tope total (US$)</Label>
              <Input
                id="ai-limit-total"
                inputMode="decimal"
                value={total}
                onChange={(e) => setTotal(e.target.value)}
                placeholder="Sin tope"
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            PickPal calcula el gasto con los tokens de cada tanda y la tarifa publicada del modelo, y deja de generar
            antes de pasarse; cada tanda reserva lo máximo que podría costar, así que el tope corta un poco antes. Quitar la
            clave quita también sus topes y su gasto. Es una estimación, no tu factura: para un límite que no se pueda saltar, ponlo también en{" "}
            {savedProvider?.keyConsole ?? "la consola de tu proveedor"}.
          </p>
          {limitsDirty && (
            <Button type="submit" size="sm" pending={savingLimits}>
              Guardar topes
            </Button>
          )}
        </form>
      )}

      <Dialog open={confirming !== null} onOpenChange={(open) => !open && setConfirming(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirming === "remove" ? "¿Quitar tu clave de IA?" : "¿Poner a cero el gasto total?"}
            </DialogTitle>
            <DialogDescription>
              {confirming === "remove"
                ? "Se borran la clave, sus topes y el gasto apuntado, y las ideas vuelven a la versión gratuita. Para volver a usarla tendrás que pegarla otra vez."
                : `El total vuelve a 0 y el tope total empieza a contar desde hoy. Lo gastado hasta ahora (${mine ? usd(mine.totalSpentMicros) : ""}) deja de contar. El gasto del mes no cambia.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose
              render={
                <Button variant="outline" disabled={removing || resetting}>
                  Cancelar
                </Button>
              }
            />
            <Button
              variant="destructive"
              onClick={confirming === "remove" ? handleRemove : handleReset}
              pending={confirming === "remove" ? removing : resetting}
            >
              {confirming === "remove" ? "Quitar clave" : "Poner a cero"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
