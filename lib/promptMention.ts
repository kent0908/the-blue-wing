export interface PromptRange { start: number; end: number; query: string }

export function typedMention(value: string, caret: number): PromptRange | null {
  const text = value.slice(0, caret);
  const match = /[@＠]([^\s@＠，。！？、；：]*)$/u.exec(text);
  if (!match) return null;
  const before = text.slice(0, match.index);
  if (before && !/[\s\p{P}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]$/u.test(before)) return null;
  return { start: match.index, end: caret, query: match[1] };
}

/** A tap inside an inserted tag edits the whole reference, including the text after the caret. */
export function tappedMention(value: string, caret: number, tags: readonly string[]): PromptRange | null {
  const atMarker = value[caret] === "@";
  const pending = typedMention(value, atMarker ? caret + 1 : caret);
  if (!pending) return null;
  const tail = value.slice(pending.start + 1);
  const tag = tags.find(name => tail.startsWith(name) && pending.query.length <= name.length &&
    !/^[\p{L}\p{N}_-]/u.test(tail.slice(name.length)));
  return tag ? { start: pending.start, end: pending.start + 1 + tag.length, query: "" } : pending;
}
