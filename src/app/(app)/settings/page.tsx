"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth, useClerk, useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useConvex, useMutation, useQuery } from "convex/react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { ArrowUpRight, Check, Download, LogOut, Moon, Sun } from "lucide-react";
import { toast } from "sonner";
import { userErrorMessage } from "@/lib/errors";
import { api } from "../../../../convex/_generated/api";
import { geistMono } from "@/app/fonts";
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
import { Switch } from "@/components/ui/switch";
import { LoadingFallback } from "@/components/layout/LoadingFallback";
import { BlockedLists } from "@/components/lista/BlockedLists";
import { AiKeySettings } from "@/components/settings/AiKeySettings";
import { ApiKeysSection } from "@/components/settings/ApiKeysSection";
import { EmailChannelTile, PushChannelTile } from "@/components/layout/ChannelTiles";
import { cn } from "@/lib/utils";
import { dropThisDevice } from "@/lib/push";
import { clearSeenMarks } from "@/lib/listSeen";
import {
  ALL_STORES,
  STORE_ICONS,
  STORE_LABELS,
  sanitizeFavoriteStores,
  type StoreId,
} from "@/lib/stores";

const EMAIL_LEAD_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: "El mismo día" },
  { value: 2, label: "2 días antes" },
  { value: 7, label: "1 semana antes" },
  { value: 14, label: "2 semanas antes" },
];

/** Fila con interruptor: el texto ocupa la fila y también lo cambia. */
const SWITCH_ROW_LABEL =
  "min-h-11 flex-1 cursor-pointer leading-snug pointer-coarse:min-h-12 pointer-coarse:text-base";

export default function SettingsPage() {
  const { isLoaded, isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;
  const router = useRouter();
  const ready = isLoaded && isSignedIn;
  const settings = useQuery(api.settings.getMine, ready ? {} : "skip");
  const setMine = useMutation(api.settings.setMine);
  const unsubscribePush = useMutation(api.push.unsubscribe);
  const convex = useConvex();
  const { resolvedTheme, setTheme } = useTheme();

  const [emailEnabled, setEmailEnabled] = useState(false);
  const [emailDays, setEmailDays] = useState<number[]>([]);
  const [listUpdates, setListUpdates] = useState(true);
  const [dateReminders, setDateReminders] = useState(true);
  const [giftUpdates, setGiftUpdates] = useState(true);
  // Si «Este móvil» está encendida; undefined mientras se comprueba.
  const [pushOn, setPushOn] = useState<boolean | undefined>(undefined);
  const [favoriteStores, setFavoriteStores] = useState<StoreId[]>([]);
  const [mounted, setMounted] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  // Tras la primera carga, ignoramos cambios externos en `settings` para no
  // pisar actualizaciones optimistas que aún están viajando al servidor.
  const initializedRef = useRef(false);
  // Pill flotante "Guardado" — mismo patrón que /people/[id]/page.tsx
  const [savedRecently, setSavedRecently] = useState(false);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    };
  }, []);

  const isDark = mounted ? resolvedTheme === "dark" : false;

  useEffect(() => {
    if (settings && !initializedRef.current) {
      setEmailEnabled(settings.emailNotificationsEnabled);
      // Defensive: el backend puede devolver número (legacy) o array (nuevo)
      // mientras se propagan los despliegues. Normalizamos siempre a array.
      const raw = settings.emailNotifyDaysBefore as number | number[];
      setEmailDays(typeof raw === "number" ? [raw] : Array.isArray(raw) ? raw : []);
      setFavoriteStores(sanitizeFavoriteStores(settings.favoriteStores));
      setListUpdates(settings.listUpdatesEmail);
      setDateReminders(settings.dateReminders);
      setGiftUpdates(settings.giftUpdates);
      initializedRef.current = true;
    }
  }, [settings]);

  if (!ready || settings === undefined) {
    return <LoadingFallback />;
  }

  // Helper: aplica patch optimista, llama al servidor, dispara el pill
  // "Guardado" en éxito y revierte + toast.error en fallo. Mismo patrón que
  // el autosave de la ficha de persona (silencio en éxito, toast en error).
  const save = async (
    patch: Parameters<typeof setMine>[0],
    revert: () => void,
  ) => {
    try {
      await setMine(patch);
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      setSavedRecently(true);
      savedTimerRef.current = setTimeout(() => setSavedRecently(false), 2000);
    } catch (err) {
      revert();
      toast.error(userErrorMessage(err, "No se pudo guardar"));
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const datos = await convex.query(api.exportData.mine, {});
      // La marca de tiempo se pone aquí y no en el servidor: una query de
      // Convex debe ser determinista, y el reloj del usuario es el que importa
      // para nombrar el archivo.
      const ahora = new Date();
      const contenido = JSON.stringify(
        { exportadoEl: ahora.toISOString(), ...datos },
        null,
        2,
      );
      const url = URL.createObjectURL(
        new Blob([contenido], { type: "application/json" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `pickpal-${ahora.toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(userErrorMessage(err, "No se pudo preparar la descarga"));
    } finally {
      setExporting(false);
    }
  };

  const handleEmailToggle = (checked: boolean) => {
    if (checked && !settings.email) {
      toast.error(
        "No encontramos tu email. Verifícalo en tu cuenta para activar las notificaciones.",
      );
      return;
    }
    const previous = emailEnabled;
    setEmailEnabled(checked);
    save(
      { emailNotificationsEnabled: checked },
      () => setEmailEnabled(previous),
    );
  };

  const handleEmailDayToggle = (day: number) => {
    const willCheck = !emailDays.includes(day);
    const next = willCheck
      ? [...emailDays, day].sort((a, b) => a - b)
      : emailDays.filter((d) => d !== day);
    if (next.length === 0) {
      toast.error("Selecciona al menos una antelación.");
      return;
    }
    const previous = emailDays;
    setEmailDays(next);
    save(
      { emailNotifyDaysBefore: next },
      () => setEmailDays(previous),
    );
  };

  const handleDateRemindersToggle = (checked: boolean) => {
    const previous = dateReminders;
    setDateReminders(checked);
    save({ dateReminders: checked }, () => setDateReminders(previous));
  };

  const handleListUpdatesToggle = (checked: boolean) => {
    const previous = listUpdates;
    setListUpdates(checked);
    save({ listUpdatesEmail: checked }, () => setListUpdates(previous));
  };

  const handleGiftUpdatesToggle = (checked: boolean) => {
    const previous = giftUpdates;
    setGiftUpdates(checked);
    save({ giftUpdates: checked }, () => setGiftUpdates(previous));
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    let res: Response;
    try {
      res = await fetch("/api/account/delete", { method: "POST" });
    } catch {
      toast.error("No se pudo eliminar la cuenta");
      setDeleting(false);
      return;
    }
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      toast.error(data.error ?? "No se pudo eliminar la cuenta");
      setDeleting(false);
      return;
    }
    // Tras un OK la cuenta ya no existe: nunca mostramos un error falso.
    // signOut puede lanzar si Clerk ya invalidó la sesión al borrar el
    // usuario; en ese caso basta con volver a la landing.
    try {
      await signOut({ redirectUrl: "/" });
    } catch {
      // sesión ya invalidada
    }
    router.push("/");
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    // Antes de salir, con la sesión aún abierta: los avisos y las marcas de
    // «visto» de esta cuenta no se quedan en este navegador.
    await dropThisDevice((endpoint) => unsubscribePush({ endpoint }));
    clearSeenMarks();
    try {
      await signOut({ redirectUrl: "/" });
    } catch {
      toast.error("No se pudo cerrar la sesión");
      setSigningOut(false);
    }
  };

  const handleStoreToggle = (store: StoreId) => {
    const willCheck = !favoriteStores.includes(store);
    const next = willCheck
      ? ALL_STORES.filter((s) => [...favoriteStores, store].includes(s))
      : favoriteStores.filter((s) => s !== store);

    if (next.length === 0) {
      toast.error("Selecciona al menos una tienda.");
      return;
    }
    const previous = favoriteStores;
    setFavoriteStores(next);
    save({ favoriteStores: next }, () => setFavoriteStores(previous));
  };

  return (
    <main className="flex flex-1 flex-col gap-8 p-4 sm:p-6 lg:p-8 max-w-xl">
      <div>
        <h1 className="text-4xl font-medium">Ajustes</h1>
      </div>

      <section className="space-y-3 rounded-xl border p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <Label htmlFor="theme-toggle" className={SWITCH_ROW_LABEL}>Modo oscuro</Label>
          </div>
          <div className="flex items-center gap-2">
            <Sun className="size-4 text-muted-foreground" aria-hidden />
            <Switch
              id="theme-toggle"
              checked={isDark}
              onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
              suppressHydrationWarning
            />
            <Moon className="size-4 text-muted-foreground" aria-hidden />
          </div>
        </div>
      </section>

      <section className="space-y-3 rounded-xl border p-5">
        <h2 className="font-sans text-sm font-medium">Avisos</h2>
        <div>
          <p className="text-xs font-medium text-muted-foreground">¿De qué?</p>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="date-reminders-toggle" className={SWITCH_ROW_LABEL}>Cumpleaños y fechas</Label>
            <Switch id="date-reminders-toggle" checked={dateReminders} onCheckedChange={handleDateRemindersToggle} />
          </div>
          {dateReminders && (
            <div role="group" aria-label="Con cuánta antelación" className="mb-1 flex flex-wrap gap-2">
              {EMAIL_LEAD_OPTIONS.map((opt) => {
                const checked = emailDays.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={checked}
                    onClick={() => handleEmailDayToggle(opt.value)}
                    className={[
                      "inline-flex h-8 items-center rounded-full border px-3 text-sm press pointer-coarse:h-10 pointer-coarse:px-3.5 pointer-coarse:text-[15px]",
                      checked
                        ? "border-foreground bg-foreground text-background"
                        : "border-border hover:bg-muted active:bg-muted",
                    ].join(" ")}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}
          <div id="listas" className="flex items-center justify-between gap-3">
            <Label htmlFor="list-updates-toggle" className={cn(SWITCH_ROW_LABEL, "flex-col items-start justify-center gap-1 py-1.5")}>
              Listas compartidas
              <span className="text-xs font-normal text-muted-foreground">Cuando apuntan algo nuevo</span>
            </Label>
            <Switch id="list-updates-toggle" checked={listUpdates} onCheckedChange={handleListUpdatesToggle} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="gift-updates-toggle" className={cn(SWITCH_ROW_LABEL, "flex-col items-start justify-center gap-1 py-1.5")}>
              Regalos a medias
              <span className="text-xs font-normal text-muted-foreground">Quién se apunta, compra o se quita. Solo en el móvil</span>
            </Label>
            <Switch id="gift-updates-toggle" checked={giftUpdates} onCheckedChange={handleGiftUpdatesToggle} />
          </div>
        </div>
        <div className="space-y-2 border-t pt-3">
          <p className="text-xs font-medium text-muted-foreground">¿Por dónde?</p>
          <div className="grid grid-cols-2 gap-2">
            <PushChannelTile onChange={setPushOn} />
            <EmailChannelTile
              email={settings.email}
              on={emailEnabled}
              onToggle={() => handleEmailToggle(!emailEnabled)}
            />
          </div>
          {(dateReminders || listUpdates || giftUpdates) && !emailEnabled && pushOn === false && (
            <p className="text-sm text-destructive">Así no te llegará ningún aviso.</p>
          )}
        </div>
      </section>

      <section className="space-y-3 rounded-xl border p-5">
        <div className="space-y-1">
          <Label>Tiendas para recomendaciones</Label>
          <p className="text-xs text-muted-foreground">
            Dónde buscar los regalos físicos.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          {ALL_STORES.map((store) => {
            const checked = favoriteStores.includes(store);
            return (
              <label
                key={store}
                htmlFor={`store-${store}`}
                className={[
                  "flex items-center gap-2 rounded-lg border px-3 py-2 text-sm cursor-pointer press press-soft pointer-coarse:min-h-12 pointer-coarse:gap-3 pointer-coarse:text-base",
                  checked
                    ? "border-border bg-muted"
                    : "border-border/50 hover:border-border",
                ].join(" ")}
              >
                <input
                  id={`store-${store}`}
                  type="checkbox"
                  checked={checked}
                  onChange={() => handleStoreToggle(store)}
                  className="size-4 rounded border-input accent-primary pointer-coarse:size-[22px]"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={STORE_ICONS[store]} alt="" className="size-4 rounded-sm object-contain bg-white p-px pointer-coarse:size-5" aria-hidden />
                <span className="min-w-0 font-medium [overflow-wrap:anywhere]">{STORE_LABELS[store]}</span>
              </label>
            );
          })}
        </div>
      </section>

      <AiKeySettings />

      <section className="space-y-3 rounded-xl border p-5">
        <div className="space-y-1">
          <Label>Legal</Label>
        </div>
        <div className="flex flex-col gap-2">
          <Link
            href="/privacidad"
            className="inline-flex items-center gap-2 text-sm font-medium text-foreground underline-offset-4 hover:underline pointer-coarse:min-h-11"
          >
            Política de privacidad
            <ArrowUpRight className="size-4" aria-hidden />
          </Link>
          <Link
            href="/terminos"
            className="inline-flex items-center gap-2 text-sm font-medium text-foreground underline-offset-4 hover:underline pointer-coarse:min-h-11"
          >
            Términos y condiciones de uso
            <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        </div>
      </section>

      <BlockedLists />

      <ApiKeysSection />

      <section className="space-y-3 rounded-xl border p-5">
        <div className="space-y-1">
          <Label>Descargar mis datos</Label>
          <p className="text-xs text-muted-foreground">
            Un archivo JSON con todo lo que PickPal guarda de ti: tus seres
            queridos con sus fechas, notas e historial, tus ideas guardadas y
            tus ajustes. Los datos de acceso (nombre, correo, contraseña) los
            gestiona Clerk y se piden allí.
          </p>
        </div>
        <Button variant="outline" className="h-auto min-h-9 whitespace-normal py-1.5" onClick={handleExport} pending={exporting}>
          <Download className="size-4" aria-hidden />
          Descargar JSON
        </Button>
      </section>

      <section className="space-y-3 rounded-xl border p-5">
        <div className="space-y-1">
          <Label>Sesión</Label>
          <p className="text-xs text-muted-foreground">
            {email ? <>Has entrado como {email}. </> : null}
            Cierra la sesión en este dispositivo; tus datos se quedan como
            están.
          </p>
        </div>
        <Button variant="outline" className="h-auto min-h-9 whitespace-normal py-1.5" onClick={handleSignOut} pending={signingOut}>
          <LogOut className="size-4" aria-hidden />
          Cerrar sesión
        </Button>
      </section>

      <section className="space-y-3 rounded-xl border border-destructive/30 p-5">
        <div className="space-y-1">
          <Label className="text-destructive">Eliminar cuenta</Label>
          <p className="text-xs text-muted-foreground">
            Borra tu cuenta y tus datos en PickPal: seres queridos, ocasiones,
            historial de regalos y ajustes. Cada ficha que compartiste pasa a
            la primera persona que invitaste, y lo que añadiste a fichas de
            otros se queda en ellas. Esta acción no se puede deshacer.
          </p>
        </div>
        <Button
          variant="destructive"
          className="h-auto min-h-9 whitespace-normal py-1.5"
          onClick={() => {
            setDeleteConfirmText("");
            setDeleteOpen(true);
          }}
        >
          Eliminar mi cuenta
        </Button>
      </section>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Seguro que quieres borrar tu cuenta?</DialogTitle>
            <DialogDescription>
              Se borrarán de forma permanente tus datos en PickPal y tu cuenta
              de acceso. No se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="delete-confirm">
              Escribe <span className={`${geistMono.variable} font-mono font-semibold`}>ELIMINAR</span>{" "}
              para confirmar
            </Label>
            <Input
              id="delete-confirm"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="ELIMINAR"
              autoComplete="off"
              disabled={deleting}
            />
          </div>
          <DialogFooter>
            <DialogClose
              render={
                <Button variant="outline" disabled={deleting}>
                  Cancelar
                </Button>
              }
            />
            <Button
              variant="destructive"
              onClick={handleDeleteAccount}
              disabled={deleteConfirmText !== "ELIMINAR"} pending={deleting}
            >
              Eliminar cuenta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pill flotante "Guardado" — mismo patrón que la ficha de persona.
          El texto va condicional DENTRO de la región aria-live: un cambio de
          opacidad no se anuncia; la inserción de contenido sí. */}
      <div
        aria-live="polite"
        className={`fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-6 z-50 xl:bottom-6 flex items-center gap-2 rounded-full bg-primary px-3 py-2 text-xs font-medium text-primary-foreground shadow-md transition-all duration-300 ${
          savedRecently
            ? "opacity-100 translate-y-0"
            : "opacity-0 motion-safe:translate-y-2 pointer-events-none"
        }`}
      >
        {savedRecently ? (
          <>
            <Check className="size-3" aria-hidden />
            Guardado
          </>
        ) : null}
      </div>
    </main>
  );
}
