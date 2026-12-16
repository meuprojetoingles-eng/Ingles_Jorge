/** Reads an English sentence aloud with the browser's voice. Call it from a click handler only. */
export function speak(text: string, rate = 0.95) {
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-US";
  utterance.rate = rate;
  window.speechSynthesis.speak(utterance);
}
