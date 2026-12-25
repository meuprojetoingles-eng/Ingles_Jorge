export type Turn = { role: "user" | "assistant"; text: string };

/** A report needs at least this many words from the learner to say anything useful. */
export const MIN_USER_WORDS = 15;

/** Caption fragments arrive in small pieces: join them, exactly as sent, into one row per speaker turn. */
export function appendDelta(turns: Turn[], role: Turn["role"], delta: string): Turn[] {
  if (!delta) return turns;
  const last = turns.at(-1);
  if (last && last.role === role) {
    return [...turns.slice(0, -1), { role, text: last.text + delta }];
  }
  return [...turns, { role, text: delta }];
}

export function countUserWords(turns: Turn[]): number {
  return turns
    .filter((turn) => turn.role === "user")
    .reduce((total, turn) => total + turn.text.split(/\s+/).filter(Boolean).length, 0);
}

/** Join everything the learner said into one string for correction and reports. */
export function joinUserTranscript(turns: Turn[]): string {
  return turns
    .filter((turn) => turn.role === "user")
    .map((turn) => turn.text.trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}
