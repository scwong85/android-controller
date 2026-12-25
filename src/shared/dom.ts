export type Verdict = 'good' | 'bad' | 'none';

export const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;

export function show(id: string, text: string, verdict: Verdict = 'none'): void {
  const node = el(id);
  node.textContent = text;
  node.dataset.verdict = verdict;
}

/** Shows an alert box, or hides it for an empty text. */
export function showMessage(id: string, text: string): void {
  const node = el(id);
  node.textContent = text;
  node.hidden = text === '';
}
