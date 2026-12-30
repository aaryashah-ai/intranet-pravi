import type { Colleague, PersonId, Tone } from "./types";

/**
 * Everyone who works here, for turning ids into names anywhere on the screen.
 * The store fills this in before it shows a page.
 */
let byId = new Map<string, Colleague>();
let toneByName = new Map<string, Tone>();

export function rememberPeople(people: Colleague[], me?: { userId: string; name: string; tone: Tone }) {
  // the backend names people by employee id in some places and by account id in others
  byId = new Map(people.flatMap((person) => [[person.id, person], [person.userId, person]] as const));
  toneByName = new Map(people.map((person) => [person.name, person.tone]));
  if (me && !byId.has(me.userId)) {
    toneByName.set(me.name, me.tone);
    byId.set(me.userId, { id: "", userId: me.userId, name: me.name, jobTitle: "", teamId: null, team: null, department: null, managerId: null, leadsTeam: false, tone: me.tone });
  }
}

export const personOf = (id: PersonId | null) => (id ? byId.get(id) : undefined);

/** People who left are no longer in the list. */
export const nameOf = (id: PersonId | null) => personOf(id)?.name ?? "A former colleague";

export const namesOf = (ids: PersonId[]) => ids.map(nameOf).join(" and ");

export const toneOf = (name: string): Tone => toneByName.get(name) ?? "guest";
