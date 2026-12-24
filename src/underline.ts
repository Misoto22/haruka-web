/** One line under a row of words, which glides to the chosen one. To be called again when another is chosen. */
export function underlined(row: HTMLElement, chosen: string): () => void {
  row.classList.add('glide');
  const go = () => {
    const at = row.querySelector<HTMLElement>(chosen);
    if (!at?.offsetWidth) return;
    row.style.setProperty('--x', `${at.offsetLeft}px`);
    row.style.setProperty('--w', `${at.offsetWidth}px`);
    // It appears in its place and moves only from then on.
    if (!row.classList.contains('placed')) requestAnimationFrame(() => row.classList.add('placed'));
  };
  const watch = new ResizeObserver(go);
  watch.observe(row);
  for (const word of row.children) watch.observe(word);
  return go;
}
