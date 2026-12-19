import { describe, expect, it } from "vitest";

import { computeStreak, lastDays } from "@/lib/progress";
import { clampScore, parseScorecard } from "@/lib/scorecard";
import { isRegister, registerIds } from "@/lib/register";
import { isSpeakMode, recognitionLang, recognitionListeningHint, speakModeIds } from "@/lib/speak-mode";
import { samConversationSystemInstruction } from "@/lib/sam-prompts";
import { compareShadowing } from "@/lib/shadowing";
import { difficulties, difficultyIds, isDifficulty, learnerLevel, topics } from "@/lib/topics";
import { appendDelta, countUserWords, MIN_USER_WORDS } from "@/lib/transcript";

describe("streak", () => {
  it("counts consecutive days ending today", () => {
    expect(computeStreak(["2026-12-14", "2026-12-15", "2026-12-16"], "2026-12-16")).toBe(3);
  });
  it("stays alive when today has no session yet", () => {
    expect(computeStreak(["2026-12-14", "2026-12-15"], "2026-12-16")).toBe(2);
  });
  it("resets after a missed day", () => {
    expect(computeStreak(["2026-12-12", "2026-12-13"], "2026-12-16")).toBe(0);
  });
  it("crosses a month boundary", () => {
    expect(computeStreak(["2026-11-30", "2026-12-01"], "2026-12-01")).toBe(2);
  });
  it("fills empty days in the weekly view", () => {
    const week = lastDays([{ day: "2026-12-15", seconds: 120, sessions: 1, avg_score: 80 }], "2026-12-16", 7);
    expect(week.map((day) => day.seconds)).toEqual([0, 0, 0, 0, 0, 120, 0]);
  });
});

describe("clarity score", () => {
  it("is always a whole number from 0 to 100", () => {
    expect(clampScore(104)).toBe(100);
    expect(clampScore(-3)).toBe(0);
    expect(clampScore(72.6)).toBe(73);
  });
  it("fills in newer scorecard fields for older saved reports", () => {
    const legacy = {
      clarity_score: 70,
      summary: "Bom começo.",
      highlight_vocabulary: [],
      gaps: [{ quote: "I goed", issue: "passado", kind: "grammar" }],
      native_rewrites: [],
      vault: [],
    };
    const card = parseScorecard(legacy);
    expect(card?.discourse_markers).toEqual([]);
    expect(card?.gaps[0]?.suggested_english).toBe("");
  });
});

describe("register", () => {
  it("recognises the three speech registers", () => {
    expect(registerIds).toEqual(["casual", "neutral", "polite"]);
    expect(isRegister("polite")).toBe(true);
    expect(isRegister("formal")).toBe(false);
  });
});

describe("speak mode", () => {
  it("lets the learner speak English or Portuguese, and Sam still answers in English", () => {
    expect(speakModeIds).toEqual(["english", "portuguese"]);
    expect(isSpeakMode("portuguese")).toBe(true);
    expect(isSpeakMode("spanish")).toBe(false);
    expect(recognitionLang("english")).toBe("en-US");
    expect(recognitionLang("portuguese")).toBe("pt-BR");
    expect(recognitionListeningHint("english")).toContain("inglês");
    expect(recognitionListeningHint("portuguese")).toContain("português");
  });
  it("tells Sam to expect Portuguese and still reply in English", () => {
    const prompt = samConversationSystemInstruction({
      topic: "How rain forms",
      difficulty: "medium",
      register: "neutral",
      speakMode: "portuguese",
    });
    expect(prompt).toContain("Brazilian Portuguese");
    expect(prompt).toContain("Always answer in English yourself");
  });
});

describe("transcript", () => {
  it("joins fragments from the same speaker and starts a new turn on a speaker change", () => {
    let turns = appendDelta([], "assistant", "Hi! ");
    turns = appendDelta(turns, "assistant", "Ready?");
    turns = appendDelta(turns, "user", "Yes, so a microwave");
    expect(turns).toEqual([
      { role: "assistant", text: "Hi! Ready?" },
      { role: "user", text: "Yes, so a microwave" },
    ]);
  });
  it("counts only the learner's words toward the minimum for a report", () => {
    const turns = [
      { role: "assistant" as const, text: "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen" },
      { role: "user" as const, text: "it heats the water" },
    ];
    expect(countUserWords(turns)).toBe(4);
    expect(countUserWords(turns)).toBeLessThan(MIN_USER_WORDS);
  });
});

describe("levels", () => {
  it("offers A1 and A2 before the three original levels", () => {
    expect(difficulties.map((level) => level.id)).toEqual(["a1", "a2", "easy", "medium", "hard"]);
    expect(isDifficulty("a1")).toBe(true);
    expect(isDifficulty("a2")).toBe(true);
    expect(isDifficulty("c2")).toBe(false);
  });
  it("tells Sam and the coach the learner's real level", () => {
    expect(learnerLevel("a1")).toContain("A1");
    expect(learnerLevel("a2")).toContain("A2");
    expect(learnerLevel("medium")).toBe("B1 to C1");
  });
  it("has topics to pick at every level", () => {
    for (const id of difficultyIds) {
      expect(topics.filter((topic) => topic.difficulty === id).length).toBeGreaterThanOrEqual(5);
    }
  });
});

describe("shadowing", () => {
  it("counts every word when the learner repeats the sentence, ignoring capitals and punctuation", () => {
    const result = compareShadowing("I've been working here, for two years.", "ive been working here for two years");
    expect(result.said).toBe(7);
    expect(result.percent).toBe(100);
  });
  it("marks the words the learner skipped", () => {
    const result = compareShadowing("It depends on the weather", "it depends the weather");
    expect(result.words.map((word) => word.said)).toEqual([true, true, false, true, true]);
    expect(result.percent).toBe(80);
  });
  it("does not count a repeated word twice", () => {
    const result = compareShadowing("the cat sat", "the the the");
    expect(result.said).toBe(1);
  });
  it("gives zero when nothing was recognized", () => {
    expect(compareShadowing("How are you?", "").percent).toBe(0);
  });
});
