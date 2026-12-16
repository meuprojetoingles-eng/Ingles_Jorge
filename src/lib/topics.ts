/** Every level a call can run at, easiest first. The relay, the report and the pages all read this list. */
export const difficultyIds = ["a1", "a2", "easy", "medium", "hard"] as const;
export type Difficulty = (typeof difficultyIds)[number];
export type CategoryId = "everyday" | "situations" | "tech" | "travel" | "business" | "dilemmas";

export type Topic = {
  id: string;
  title: string;
  category: CategoryId;
  difficulty: Difficulty;
  seconds: number;
};

export const categories: Array<{ id: CategoryId; label: string }> = [
  { id: "everyday", label: "Cotidiano" },
  { id: "situations", label: "Situações do dia a dia" },
  { id: "tech", label: "Tecnologia" },
  { id: "travel", label: "Viagens" },
  { id: "business", label: "Negócios" },
  { id: "dilemmas", label: "Dilemas morais" },
];

export const difficulties: Array<{ id: Difficulty; label: string; hint: string }> = [
  { id: "a1", label: "A1 · Iniciante", hint: "Frases curtas sobre você" },
  { id: "a2", label: "A2 · Básico", hint: "Rotina, gostos e lugares" },
  { id: "easy", label: "Fácil", hint: "Conceitos concretos" },
  { id: "medium", label: "Médio", hint: "Processos e histórias" },
  { id: "hard", label: "Desafiador", hint: "Ideias abstratas e opiniões" },
];

export const topics: Topic[] = [
  { id: "a1-morning", title: "Your morning routine", category: "everyday", difficulty: "a1", seconds: 60 },
  { id: "a1-food", title: "Your favorite food", category: "everyday", difficulty: "a1", seconds: 60 },
  { id: "a1-family", title: "Your family", category: "everyday", difficulty: "a1", seconds: 60 },
  { id: "a1-phone", title: "What you do on your phone", category: "tech", difficulty: "a1", seconds: 60 },
  { id: "a1-city", title: "The city where you live", category: "travel", difficulty: "a1", seconds: 60 },
  { id: "a1-workday", title: "Your day at work or school", category: "business", difficulty: "a1", seconds: 60 },
  { id: "a1-pets", title: "Cats or dogs: which one you like more", category: "dilemmas", difficulty: "a1", seconds: 60 },
  { id: "a1-small-talk", title: "Small talk when you meet someone new", category: "situations", difficulty: "a1", seconds: 60 },
  { id: "a1-bus-stop", title: "Waiting at a bus stop: what to say", category: "situations", difficulty: "a1", seconds: 60 },
  { id: "a2-weekend", title: "What you did last weekend", category: "everyday", difficulty: "a2", seconds: 75 },
  { id: "a2-home", title: "What your home looks like", category: "everyday", difficulty: "a2", seconds: 75 },
  { id: "a2-recipe", title: "How to make a simple meal you like", category: "everyday", difficulty: "a2", seconds: 90 },
  { id: "a2-app", title: "An app you use every day", category: "tech", difficulty: "a2", seconds: 75 },
  { id: "a2-message", title: "How to send a photo to a friend", category: "tech", difficulty: "a2", seconds: 75 },
  { id: "a2-commute", title: "How you get to work or school", category: "travel", difficulty: "a2", seconds: 75 },
  { id: "a2-place", title: "A place you want to visit", category: "travel", difficulty: "a2", seconds: 75 },
  { id: "a2-coffee-order", title: "How to order a coffee", category: "business", difficulty: "a2", seconds: 75 },
  { id: "a2-shopping", title: "Where you buy your food and why", category: "business", difficulty: "a2", seconds: 75 },
  { id: "a2-friend", title: "What makes a good friend", category: "dilemmas", difficulty: "a2", seconds: 90 },
  { id: "a2-city-country", title: "City or countryside: where you would live", category: "dilemmas", difficulty: "a2", seconds: 90 },
  { id: "a2-running-late", title: "Telling a friend you are running late", category: "situations", difficulty: "a2", seconds: 75 },
  { id: "a2-doctor-wait", title: "What happens when you wait at the doctor's office", category: "situations", difficulty: "a2", seconds: 90 },
  { id: "microwave", title: "How a microwave heats your food", category: "everyday", difficulty: "easy", seconds: 90 },
  { id: "coffee", title: "How to make a good cup of coffee", category: "everyday", difficulty: "easy", seconds: 90 },
  { id: "easy-neighbor", title: "Saying hi to a neighbor you barely know", category: "situations", difficulty: "easy", seconds: 90 },
  { id: "easy-wrong-order", title: "What to do when your food order is wrong", category: "situations", difficulty: "easy", seconds: 90 },
  { id: "sky", title: "Why the sky is blue", category: "everyday", difficulty: "medium", seconds: 120 },
  { id: "titanic", title: "The story of the Titanic", category: "everyday", difficulty: "medium", seconds: 150 },
  { id: "medium-awkward", title: "Handling an awkward silence in a conversation", category: "situations", difficulty: "medium", seconds: 120 },
  { id: "medium-plans-change", title: "When weekend plans change at the last minute", category: "situations", difficulty: "medium", seconds: 120 },
  { id: "habits", title: "Why habits are so hard to change", category: "everyday", difficulty: "hard", seconds: 180 },
  { id: "wifi", title: "How Wi-Fi works", category: "tech", difficulty: "medium", seconds: 90 },
  { id: "password", title: "What makes a password strong", category: "tech", difficulty: "easy", seconds: 90 },
  { id: "search", title: "How a search engine finds an answer", category: "tech", difficulty: "medium", seconds: 120 },
  { id: "ai-jobs", title: "Whether AI will change your job", category: "tech", difficulty: "hard", seconds: 180 },
  { id: "airport", title: "What happens at an airport before you board", category: "travel", difficulty: "easy", seconds: 90 },
  { id: "trip", title: "The best trip you ever took", category: "travel", difficulty: "medium", seconds: 150 },
  { id: "jetlag", title: "Why jet lag happens", category: "travel", difficulty: "medium", seconds: 120 },
  { id: "tourism", title: "Whether tourism helps or hurts a city", category: "travel", difficulty: "hard", seconds: 180 },
  { id: "job", title: "What you do at work", category: "business", difficulty: "easy", seconds: 90 },
  { id: "inflation", title: "What inflation is", category: "business", difficulty: "medium", seconds: 120 },
  { id: "startup", title: "How a startup makes money", category: "business", difficulty: "medium", seconds: 150 },
  { id: "remote", title: "Whether remote work is better than the office", category: "business", difficulty: "hard", seconds: 180 },
  { id: "wallet", title: "What you would do if you found a wallet", category: "dilemmas", difficulty: "easy", seconds: 90 },
  { id: "white-lie", title: "When a white lie is okay", category: "dilemmas", difficulty: "medium", seconds: 150 },
  { id: "trolley", title: "The trolley problem", category: "dilemmas", difficulty: "hard", seconds: 180 },
  { id: "privacy", title: "Whether privacy matters if you have nothing to hide", category: "dilemmas", difficulty: "hard", seconds: 180 },
  { id: "hard-disagree", title: "Disagreeing politely without sounding rude", category: "situations", difficulty: "hard", seconds: 180 },
  { id: "hard-bad-news", title: "Giving someone gentle bad news in person", category: "situations", difficulty: "hard", seconds: 180 },
];

export function isDifficulty(value: unknown): value is Difficulty {
  return typeof value === "string" && (difficultyIds as readonly string[]).includes(value);
}

/** The learner's English level for a call level, as told to Sam and to the report coach. */
export function learnerLevel(difficulty: Difficulty): string {
  if (difficulty === "a1") return "A1 (beginner)";
  if (difficulty === "a2") return "A2 (elementary)";
  return "B1 to C1";
}

export function categoryLabel(id: string): string {
  return categories.find((category) => category.id === id)?.label ?? "Tema livre";
}

export function difficultyLabel(id: string): string {
  return difficulties.find((difficulty) => difficulty.id === id)?.label ?? "Médio";
}

/** The same challenge for everyone on a given calendar day, rotating through the list. */
export function dailyChallenge(date: Date): Topic {
  const dayNumber = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
  const pick = topics[((dayNumber % topics.length) + topics.length) % topics.length];
  if (!pick) throw new Error("No topics configured");
  return pick;
}
