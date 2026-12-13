"use client";

import { useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { RELATIONSHIPS, relationshipLabel } from "@/lib/options";
import { userErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { Notice } from "@/components/people/NoticeStack";

type Incoming = {
  personId: Id<"people">;
  name: string;
  avatarUrl: string | null;
  relationship: string;
  ownerName: string | null;
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

/**
 * «Lucía te ha compartido 4 fichas» (12-dic-2026), arriba en Seres queridos:
 * las fichas que te acaban de compartir, con qué es cada una para ti. Llega con
 * la relación de quien la compartió, salvo «Pareja», que llega sin elegir
 * (`personShares.relationshipForInvitee`). «Listo» la guarda solo para ti y la
 * tarjeta se va. Una por cada persona que te ha compartido algo.
 */
export function IncomingSharesCard({ className }: { className?: string }) {
  const { isLoaded, isSignedIn } = useAuth();
  const incoming = useQuery(api.personShares.incoming, isLoaded && isSignedIn ? {} : "skip");
  if (!incoming || incoming.length === 0) return null;

  const groups = new Map<string, Incoming[]>();
  for (const item of incoming) {
    const key = item.ownerName ?? "";
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }

  return (
    <div data-notice-group="" className={cn("flex flex-col gap-3", className)}>
      {[...groups.entries()].map(([ownerName, items]) => (
        <Notice key={ownerName}>
          <IncomingGroup ownerName={ownerName} items={items} />
        </Notice>
      ))}
    </div>
  );
}

function IncomingGroup({ ownerName, items }: { ownerName: string; items: Incoming[] }) {
  const confirm = useMutation(api.personShares.confirmIncoming);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const valueOf = (item: Incoming) => choices[item.personId] ?? item.relationship;

  const who = ownerName || "Alguien";
  const title =
    items.length === 1
      ? `${who} te ha compartido la ficha de ${items[0].name}`
      : `${who} te ha compartido ${items.length} fichas`;

  const handleDone = async () => {
    setSaving(true);
    try {
      await confirm({
        choices: items.map((item) => ({ personId: item.personId, relationship: valueOf(item) })),
      });
    } catch (err) {
      toast.error(userErrorMessage(err, "No se pudo guardar"));
    } finally {
      setSaving(false);
    }
  };

  return (
    // El mismo tinte terracota que la lista recibida: es un aviso, no una ficha más.
    <Card className="bg-[color-mix(in_oklab,var(--secondary)_8%,var(--card))] shadow-sm ring-secondary/40">
      <CardContent className="space-y-3 p-5">
        <div className="space-y-1">
          <h2 className="text-base font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">
            {items.length === 1 ? "¿Qué es para ti?" : "¿Qué es cada uno para ti?"}
          </p>
        </div>
        <ul className="space-y-2">
          {items.map((item) => {
            const value = valueOf(item);
            const selectId = `relacion-${item.personId}`;
            return (
              <li key={item.personId} className="flex items-center gap-3">
                <Avatar className="size-8">
                  {item.avatarUrl ? <AvatarImage src={item.avatarUrl} alt="" /> : null}
                  <AvatarFallback className="text-xs">{initials(item.name)}</AvatarFallback>
                </Avatar>
                <label htmlFor={selectId} className="min-w-0 flex-1 truncate text-sm">
                  {item.name}
                </label>
                <Select
                  value={value}
                  onValueChange={(v) => v && setChoices((prev) => ({ ...prev, [item.personId]: v }))}
                >
                  <SelectTrigger
                    id={selectId}
                    className={cn("w-36 shrink-0", value === "" && "border-secondary text-subtle-foreground")}
                  >
                    <span>{value === "" ? "Elegir" : relationshipLabel(value)}</span>
                  </SelectTrigger>
                  <SelectContent>
                    {RELATIONSHIPS.map((r) => (
                      <SelectItem key={r.value} value={r.value}>
                        {r.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </li>
            );
          })}
        </ul>
        <Button size="sm" onClick={handleDone} disabled={saving}>
          Listo
        </Button>
      </CardContent>
    </Card>
  );
}
