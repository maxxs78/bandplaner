/** Reduziert den AudioBuffer auf Min/Max-Werte je Pixelspalte fuer die Wellenform. */
export function computePeaks(buffer: AudioBuffer, columns: number) {
  const channel = buffer.getChannelData(0);
  const blockSize = Math.floor(channel.length / columns) || 1;
  const peaks = new Float32Array(columns * 2);

  for (let i = 0; i < columns; i++) {
    let min = 0;
    let max = 0;
    const start = i * blockSize;
    for (let j = 0; j < blockSize; j++) {
      const value = channel[start + j] ?? 0;
      if (value < min) min = value;
      if (value > max) max = value;
    }
    peaks[i * 2] = min;
    peaks[i * 2 + 1] = max;
  }
  return peaks;
}
