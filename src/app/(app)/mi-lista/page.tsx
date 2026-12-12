"use client";

import { useState } from "react";
import { OwnerListView } from "@/components/lista/OwnerListView";
import { ManagedListsCard } from "@/components/lista/ManagedListsCard";

/**
 * «Mi lista»: lo que te haría ilusión recibir, para quien te regala
 * (docs/encargo-lista.md). Es la única pantalla de la app que habla de ti y no
 * de otra persona. Lo que se marca para regalarte no aparece en ningún sitio
 * de esta página.
 *
 * Debajo (al lado desde xl), las listas que te comparten y las que llevas
 * para quien no tiene cuenta (docs/encargo-listas-ninos.md), cada una en su
 * propia página. A dos columnas, tu lista no se estira a 1024 px con el corazón
 * lejísimos del nombre.
 */
export default function MyListPage() {
  const [creating, setCreating] = useState(false);
  return (
    <main className="grid w-full max-w-5xl flex-1 content-start gap-8 p-4 sm:p-6 lg:p-8 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
      <OwnerListView
        title={<h1 className="text-4xl font-medium">Mi lista</h1>}
        onCreateList={() => setCreating(true)}
      />

      {/* xl:pt-14: el alto de la cabecera de la izquierda (título de 40 + 16), para que
          la columna empiece a la altura de la tarjeta de la lista. */}
      <div className="flex flex-col gap-8 xl:pt-14">
        <ManagedListsCard creating={creating} onCreatingChange={setCreating} />
      </div>
    </main>
  );
}
