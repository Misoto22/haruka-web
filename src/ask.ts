/** So long a file may take to begin to arrive; a connection that has died says nothing. */
const PATIENCE = 20_000;
/** Pauses in ms before a file is asked for again. */
const PAUSES = [600, 2_500, 8_000];

/** Fetches a file from `public/`, again if the line fails on the way: one lost picture must not leave a planet missing for the whole visit. */
export async function ask(name: string, priority: RequestPriority = 'auto'): Promise<Blob> {
  for (let turn = 0; ; turn++) {
    // The oldest televisions cannot call a request off.
    const stop = typeof AbortController === 'undefined' ? null : new AbortController(), timer = setTimeout(() => stop?.abort(), PATIENCE);
    let gone = false;
    try {
      const answer = await fetch(import.meta.env.BASE_URL + name, { priority, signal: stop?.signal });
      clearTimeout(timer);
      if (answer.ok) return await answer.blob();
      // What is not there will not be there in a second either.
      gone = answer.status < 500 && answer.status !== 429;
      throw new Error(String(answer.status));
    } catch (error) {
      clearTimeout(timer);
      if (gone || turn >= PAUSES.length) throw error;
    }
    await new Promise((go) => setTimeout(go, PAUSES[turn]));
  }
}
