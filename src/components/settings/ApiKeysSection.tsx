"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useAction, useMutation, useQuery } from "convex/react";
import { Copy, KeyRound, Plus } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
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
import { userErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

type Scope = "list:read" | "list:write" | "list:delete";

const SCOPES: { value: Scope; label: string; hint: string }[] = [
  { value: "list:read", label: "Ver lo que hay", hint: "Leer los elementos de la lista" },
  { value: "list:write", label: "Apuntar y editar", hint: "Añadir cosas y cambiarlas" },
  { value: "list:delete", label: "Borrar", hint: "Quitar cosas de la lista" },
];
const SCOPE_LABEL: Record<Scope, string> = {
  "list:read": "ver",
  "list:write": "apuntar y editar",
  "list:delete": "borrar",
};

const EXPIRY_OPTIONS = [
  { days: 7, label: "7 días" },
  { days: 30, label: "30 días" },
  { days: 90, label: "3 meses" },
  { days: 365, label: "1 año" },
];

/**
 * El `DialogContent` es una rejilla con una columna `auto`, que crece hasta lo
 * que mide el texto más largo que no se parte (una URL, el comando). En un
 * móvil eso la sacaba de la pantalla y había que desplazar el diálogo de lado.
 * `grid-cols-1` es `minmax(0, 1fr)`: la columna no pasa del ancho del diálogo.
 */
const DIALOG_ONE_COLUMN = "grid-cols-1";

const fecha = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric" });

const CHECK_ROW =
  "flex items-start gap-2 rounded-lg border px-3 py-2 text-sm cursor-pointer press press-soft pointer-coarse:min-h-12 pointer-coarse:gap-3 pointer-coarse:text-base";
const CHECKBOX = "mt-0.5 size-4 rounded border-input accent-primary pointer-coarse:size-[22px]";
// Las filas de listas son de una sola línea: en táctil, a 48 de alto, el nombre
// y la casilla quedaban pegados arriba.
const LIST_ROW = cn(CHECK_ROW, "pointer-coarse:items-center");
const LIST_CHECKBOX = cn(CHECKBOX, "pointer-coarse:mt-0");

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copiado`);
  } catch {
    toast.error("No se pudo copiar. Selecciónalo y cópialo a mano.");
  }
}

/**
 * «Acceso para otras apps», en Ajustes: claves de API de grano fino para que
 * un asistente de IA (por MCP) o un script apunten cosas en «Mi lista» o en
 * las listas que llevas. Cada clave puede solo lo que se marque, sobre las
 * listas que se marquen, y caduca. La clave entera se enseña una sola vez, al
 * crearla; el servidor solo guarda su hash (docs/security.md §13).
 */
export function ApiKeysSection() {
  const { isLoaded, isSignedIn } = useAuth();
  const ready = isLoaded && isSignedIn;
  const keys = useQuery(api.apiKeys.mine, ready ? {} : "skip");
  const endpoints = useQuery(api.apiKeys.endpoints, ready ? {} : "skip");
  const managed = useQuery(api.lists.myManagedLists, ready ? {} : "skip");
  const createKey = useAction(api.apiKeys.create);
  const revokeKey = useMutation(api.apiKeys.revoke);
  // Para decir «caducada» sin llamar a Date.now() en cada render. Se pone al
  // día cada minuto: una clave que caduca con Ajustes abierto pasa a «Caducó».
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<Scope[]>(["list:read", "list:write"]);
  const [ownList, setOwnList] = useState(true);
  const [managedIds, setManagedIds] = useState<Id<"managedLists">[]>([]);
  const [days, setDays] = useState(30);
  const [creating, setCreating] = useState(false);
  // La clave en claro: solo vive aquí hasta que se cierra el diálogo.
  const [created, setCreated] = useState<{ name: string; token: string } | null>(null);
  const [revoking, setRevoking] = useState<{ keyId: Id<"apiKeys">; name: string } | null>(null);
  const [revokePending, setRevokePending] = useState(false);

  if (!keys) return null;

  const openCreate = () => {
    setName("");
    setScopes(["list:read", "list:write"]);
    setOwnList(true);
    setManagedIds([]);
    setDays(30);
    setCreateOpen(true);
  };

  const toggleScope = (s: Scope) =>
    setScopes((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  const toggleManaged = (id: Id<"managedLists">) =>
    setManagedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const canCreate =
    name.trim().length > 0 && scopes.length > 0 && (ownList || managedIds.length > 0);

  const handleCreate = async () => {
    setCreating(true);
    try {
      const { token } = await createKey({
        name,
        scopes,
        ownList,
        managedListIds: managedIds,
        expiresInDays: days,
      });
      setCreateOpen(false);
      setCreated({ name: name.trim(), token });
    } catch (err) {
      toast.error(userErrorMessage(err, "No se pudo crear la clave"));
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async () => {
    if (!revoking) return;
    setRevokePending(true);
    try {
      await revokeKey({ keyId: revoking.keyId });
      toast.success("Clave revocada");
      setRevoking(null);
    } catch (err) {
      toast.error(userErrorMessage(err, "No se pudo revocar"));
    } finally {
      setRevokePending(false);
    }
  };

  const claudeCommand =
    created && endpoints
      ? `claude mcp add --transport http pickpal ${endpoints.mcpUrl} --header "Authorization: Bearer ${created.token}"`
      : null;

  return (
    <section className="space-y-3 rounded-xl border p-5">
      <div className="space-y-1">
        <Label>Acceso para otras apps</Label>
        <p className="text-xs text-muted-foreground">
          Claves para que un asistente de IA (por MCP) o un script apunte cosas
          en tu lista. Cada clave solo puede lo que marques, en las listas que
          marques, y caduca. No da acceso a tus seres queridos ni a nada más.
        </p>
      </div>

      {keys.length > 0 && (
        <ul className="divide-y rounded-lg border text-sm">
          {keys.map((k) => {
            const expired = k.expiresAt <= now;
            const lists = [
              ...(k.ownList ? ["Mi lista"] : []),
              ...k.managedLists.map((l) => (l.gone ? "una lista que ya no llevas" : `la de ${l.forName}`)),
            ];
            return (
              <li key={k.keyId} className="flex items-start justify-between gap-3 p-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="font-medium [overflow-wrap:anywhere]">
                    {k.name}{" "}
                    <span className={cn(geistMono.variable, "font-mono text-xs font-normal text-muted-foreground")}>
                      {k.prefix}…
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Puede {k.scopes.map((s) => SCOPE_LABEL[s]).join(", ")} · {lists.join(", ")}
                  </p>
                  <p className={cn("text-xs", expired ? "text-destructive" : "text-muted-foreground")}>
                    {expired ? "Caducó" : "Caduca"} el {fecha.format(k.expiresAt)} ·{" "}
                    {k.lastUsedAt ? `Último uso: ${fecha.format(k.lastUsedAt)}` : "Sin usar"}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="shrink-0 text-destructive hover:text-destructive-foreground active:text-destructive-foreground"
                  aria-label={`${expired ? "Quitar" : "Revocar"} la clave «${k.name}»`}
                  onClick={() => setRevoking({ keyId: k.keyId, name: k.name })}
                >
                  {expired ? "Quitar" : "Revocar"}
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <Button variant="outline" className="h-auto min-h-9 whitespace-normal py-1.5" onClick={openCreate}>
        <Plus className="size-4" aria-hidden />
        Crear clave
      </Button>

      <Dialog open={createOpen} onOpenChange={(open) => !creating && setCreateOpen(open)}>
        <DialogContent className={DIALOG_ONE_COLUMN}>
          <DialogHeader>
            <DialogTitle>Nueva clave</DialogTitle>
            <DialogDescription>
              Dale solo lo que necesite. Para traer una lista de otra app basta
              con ver y apuntar.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="api-key-name">Nombre</Label>
              <Input
                id="api-key-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Claude, migración…"
                maxLength={40}
                autoComplete="off"
              />
            </div>

            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">Qué puede hacer</legend>
              {SCOPES.map((s) => (
                <label key={s.value} className={CHECK_ROW}>
                  <input
                    type="checkbox"
                    className={CHECKBOX}
                    checked={scopes.includes(s.value)}
                    onChange={() => toggleScope(s.value)}
                  />
                  <span className="flex flex-col">
                    <span className="font-medium">{s.label}</span>
                    <span className="text-xs text-muted-foreground">{s.hint}</span>
                  </span>
                </label>
              ))}
            </fieldset>

            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">En qué listas</legend>
              <label className={LIST_ROW}>
                <input type="checkbox" className={LIST_CHECKBOX} checked={ownList} onChange={() => setOwnList((v) => !v)} />
                <span className="font-medium">Mi lista</span>
              </label>
              {managed?.map((l) => (
                <label key={l.listId} className={LIST_ROW}>
                  <input
                    type="checkbox"
                    className={LIST_CHECKBOX}
                    checked={managedIds.includes(l.listId)}
                    onChange={() => toggleManaged(l.listId)}
                  />
                  <span className="font-medium [overflow-wrap:anywhere]">La lista de {l.forName}</span>
                </label>
              ))}
            </fieldset>

            <div className="space-y-1.5">
              <p className="text-sm font-medium" id="api-key-expiry">Caduca en</p>
              {/* En el móvil se reparten la fila: con su ancho natural, a 390
                  «1 año» no cabía por 1,5 px y bajaba bajo el pie del diálogo. */}
              <div role="group" aria-labelledby="api-key-expiry" className="flex flex-wrap gap-2">
                {EXPIRY_OPTIONS.map((opt) => (
                  <button
                    key={opt.days}
                    type="button"
                    aria-pressed={days === opt.days}
                    onClick={() => setDays(opt.days)}
                    className={cn(
                      "inline-flex h-8 grow items-center justify-center rounded-full border px-1 text-sm press sm:grow-0 sm:px-3 pointer-coarse:h-10 pointer-coarse:text-[15px] pointer-coarse:sm:px-3.5",
                      days === opt.days
                        ? "border-foreground bg-foreground text-background"
                        : "border-border hover:bg-muted active:bg-muted",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <DialogClose render={<Button variant="outline" disabled={creating}>Cancelar</Button>} />
            <Button onClick={handleCreate} disabled={!canCreate} pending={creating}>
              <KeyRound className="size-4" aria-hidden />
              Crear clave
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* La clave solo se enseña aquí: el diálogo no se cierra con Esc, con
          un toque fuera ni con la X, solo con «Ya la he copiado». */}
      <Dialog
        open={created !== null}
        disablePointerDismissal
        onOpenChange={(open, details) => !open && details.reason === "close-press" && setCreated(null)}
      >
        <DialogContent className={DIALOG_ONE_COLUMN} showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Copia la clave ahora</DialogTitle>
            <DialogDescription>
              Solo se enseña ahora. Trátala como una contraseña; si la pierdes,
              revócala y crea otra.
            </DialogDescription>
          </DialogHeader>
          {created && (
            <div className="min-w-0 space-y-3 text-sm">
              <div className="space-y-1.5">
                <Label htmlFor="api-key-token">{created.name}</Label>
                <div className="flex gap-2">
                  <Input
                    id="api-key-token"
                    readOnly
                    value={created.token}
                    className={cn(geistMono.variable, "font-mono text-xs")}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                  <Button variant="outline" onClick={() => copy(created.token, "Clave")}>
                    <Copy className="size-4" aria-hidden />
                    Copiar
                  </Button>
                </div>
              </div>
              {endpoints && (
                <div className="space-y-1">
                  <p className="font-medium">Para conectarla</p>
                  <EndpointRow label="Servidor MCP" value={endpoints.mcpUrl} />
                  <EndpointRow label="API" value={endpoints.apiBase} />
                  {claudeCommand && (
                    <div className="space-y-1">
                      <p className="text-xs text-muted-foreground">
                        En Claude Code. Lleva la clave, así que queda en el
                        historial de tu terminal y en la configuración de
                        Claude Code: no lo compartas ni lo pegues en un chat.
                      </p>
                      <div className="flex items-start gap-2">
                        <code
                          className={cn(
                            geistMono.variable,
                            "min-w-0 flex-1 rounded-md bg-muted px-2 py-1.5 font-mono text-xs [overflow-wrap:anywhere]",
                          )}
                        >
                          {claudeCommand}
                        </code>
                        <Button variant="ghost" size="sm" onClick={() => copy(claudeCommand, "Comando")}>
                          <Copy className="size-4" aria-hidden />
                          <span className="sr-only">Copiar comando</span>
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <DialogClose render={<Button>Ya la he copiado</Button>} />
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={revoking !== null} onOpenChange={(open) => !open && !revokePending && setRevoking(null)}>
        <DialogContent className={DIALOG_ONE_COLUMN}>
          <DialogHeader>
            <DialogTitle>¿Revocar «{revoking?.name}»?</DialogTitle>
            <DialogDescription>
              Deja de funcionar en ese momento. Lo que ya apuntó se queda en tu
              lista.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" disabled={revokePending}>Cancelar</Button>} />
            <Button variant="destructive" onClick={handleRevoke} pending={revokePending}>
              Revocar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function EndpointRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="w-24 shrink-0 text-xs text-muted-foreground">{label}</span>
      <code className={cn(geistMono.variable, "min-w-0 flex-1 truncate font-mono text-xs")} title={value}>
        {value}
      </code>
      <Button variant="ghost" size="sm" onClick={() => copy(value, label)}>
        <Copy className="size-4" aria-hidden />
        <span className="sr-only">Copiar {label}</span>
      </Button>
    </div>
  );
}
