/** Kurzer synthetischer Klick zum Zeitpunkt "when" (Kontextzeit). */
export function playClick(
  context: AudioContext,
  when: number,
  accent: boolean,
  destination: AudioNode = context.destination
) {
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = "square";
  osc.frequency.value = accent ? 1600 : 1040;
  const vol = accent ? 0.5 : 0.3;
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(vol, when + 0.001);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
  osc.connect(gain);
  gain.connect(destination);
  osc.start(when);
  osc.stop(when + 0.06);
}
