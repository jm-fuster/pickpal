"use client";

import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "../../../../../convex/_generated/api";
import { BackLink } from "@/components/layout/BackLink";
import { PersonForm } from "@/components/people/PersonForm";
import { JUST_CREATED_PARAM } from "@/lib/options";
import type { PersonFormValues } from "@/lib/schemas";

export default function NewPersonPage() {
  const router = useRouter();
  const create = useMutation(api.people.create);
  const createDate = useMutation(api.importantDates.create);

  const onSubmit = async (values: PersonFormValues) => {
    const id = await create({
      name: values.name,
      relationship: values.relationship,
      interests: [],
    });

    if (values.birthDay !== undefined && values.birthMonth !== undefined) {
      try {
        await createDate({
          personId: id,
          label: "Cumpleaños",
          day: values.birthDay,
          month: values.birthMonth,
          year: values.birthYear,
          recurring: true,
        });
      } catch {
        toast.warning("Persona creada, pero el cumpleaños no se guardó.");
      }
    }

    router.replace(`/seres-queridos/${id}?${JUST_CREATED_PARAM}=1`);
  };

  return (
    <main className="flex flex-1 flex-col gap-6 p-4 sm:p-6 lg:p-8">
      <BackLink fallbackHref="/seres-queridos" label="Seres queridos" />
      <h1 className="text-4xl font-medium">Nueva persona</h1>
      <PersonForm onSubmit={onSubmit} onCancel={() => router.push("/seres-queridos")} />
    </main>
  );
}
