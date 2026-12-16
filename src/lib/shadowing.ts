export type ShadowWord = { text: string; said: boolean };
export type ShadowResult = { words: ShadowWord[]; said: number; total: number; percent: number };

/** Words are compared without capitals, accents or punctuation: "Don't," and "dont" are the same word. */
export function shadowKey(word: string): string {
  return word
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Marks which words of the model sentence the learner said, in the same order
 * (longest common subsequence), so a word said out of place does not count twice.
 */
export function compareShadowing(target: string, spoken: string): ShadowResult {
  const tokens = target.split(/\s+/).filter(Boolean);
  const targetKeys = tokens.map(shadowKey);
  const spokenKeys = spoken.split(/\s+/).map(shadowKey).filter(Boolean);
  const rows = targetKeys.length;
  const cols = spokenKeys.length;
  const width = cols + 1;
  const table = new Array<number>((rows + 1) * width).fill(0);
  const at = (row: number, col: number) => table[row * width + col] ?? 0;

  for (let row = rows - 1; row >= 0; row -= 1) {
    for (let col = cols - 1; col >= 0; col -= 1) {
      const same = targetKeys[row] !== "" && targetKeys[row] === spokenKeys[col];
      table[row * width + col] = same ? at(row + 1, col + 1) + 1 : Math.max(at(row + 1, col), at(row, col + 1));
    }
  }

  const matched = new Set<number>();
  let row = 0;
  let col = 0;
  while (row < rows && col < cols) {
    if (targetKeys[row] !== "" && targetKeys[row] === spokenKeys[col]) {
      matched.add(row);
      row += 1;
      col += 1;
    } else if (at(row + 1, col) >= at(row, col + 1)) {
      row += 1;
    } else {
      col += 1;
    }
  }

  const total = targetKeys.filter((key) => key !== "").length;
  const words = tokens.map((text, index) => ({ text, said: targetKeys[index] === "" || matched.has(index) }));
  return { words, said: matched.size, total, percent: total === 0 ? 0 : Math.round((matched.size / total) * 100) };
}
