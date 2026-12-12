import type { Id } from "../../../convex/_generated/dataModel";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export type PickablePerson = { _id: Id<"people">; name: string; avatarUrl?: string };

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

/** El avatar pequeño de cada ficha en los selectores de «¿Quién es en tu libreta?». */
export function PersonPickerAvatar({ person }: { person: PickablePerson }) {
  return (
    <Avatar size="sm">
      {person.avatarUrl ? <AvatarImage src={person.avatarUrl} alt="" /> : null}
      <AvatarFallback>{initials(person.name)}</AvatarFallback>
    </Avatar>
  );
}
