"use client";

import { Fragment } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { Card, CardContent } from "@/components/ui/card";
import { SharedListSection } from "@/components/lista/PersonListSection";
import type { GiveTarget, ImportantDate, SharedList } from "@/components/people/ideaParts";
import type { StoreId } from "@/lib/stores";
import type { PickablePerson } from "@/components/lista/PersonPickerAvatar";

/**
 * Su lista, si te la ha compartido, debajo de la ocasión abierta (12-dic-2026,
 * docs/design-system.md · «Ficha: una ocasión cada vez»). Lo que has marcado
 * no se repite aquí: está arriba, en su ocasión. Las ideas guardadas ya no
 * tienen sección propia («Otras ideas»): cada una vive en su chip. Sin listas,
 * la tarjeta no aparece.
 */
export function TheirListsCard({
  personId,
  personName,
  lists,
  people,
  dates,
  occasion,
  favoriteStores,
  onGive,
}: {
  personId: Id<"people">;
  personName: string;
  lists: SharedList[];
  people: PickablePerson[];
  dates: ImportantDate[];
  /** La ocasión abierta arriba, si está por llegar. */
  occasion: ImportantDate | null;
  favoriteStores: StoreId[];
  onGive: (target: GiveTarget) => void;
}) {
  if (lists.length === 0) return null;
  const hiddenItemIds = new Set<string>(
    lists.flatMap((l) => l.items.filter((i) => i.state === "mine").map((i) => i._id)),
  );

  return (
    <Card className="border-border/60 shadow-sm">
      <CardContent className="space-y-6 p-5">
        {lists.map((list, i) => (
          <Fragment key={list.shareId}>
            {i > 0 && <hr className="border-border/60" />}
            <SharedListSection
              list={list}
              // Con una sola lista, el nombre de la ficha, que es como la conoces
              // tú. Con dos (raro), el de cada dueña, para distinguirlas.
              name={lists.length > 1 ? (list.forName ?? list.ownerName ?? list.ownerEmail ?? personName) : personName}
              personId={personId}
              people={people}
              dates={dates}
              occasion={occasion}
              favoriteStores={favoriteStores}
              hiddenItemIds={hiddenItemIds}
              onGive={onGive}
            />
          </Fragment>
        ))}
      </CardContent>
    </Card>
  );
}
