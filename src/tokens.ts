// MoonScript uses indentation for blocks and spaces to tell calls apart from
// other expressions, so several tokens depend on the text around them. The
// tokenizers here make those decisions, much as MoonScript's own parser does.
// The layout tokenizer follows the one in the CoffeeScript grammar
// (https://github.com/exercism/codemirror-lang-coffeescript).

import { ContextTracker, ExternalTokenizer, InputStream, Stack } from '@lezer/lr';
import {
  newline,
  indent,
  dedent,
  lineSkip,
  unaryMinus,
  callParen,
  paramOpen,
  indexBracket,
  atProp,
  shorthandColon,
  defIdentifier,
  targetComma,
  forDo,
  keywordKey,
  updateKeyword,
  builtinName,
  moduleName,
  LongString,
  BlockComment,
  ParenL,
  BracketL,
  BraceL,
  ParenR,
  BracketR,
  BraceR,
  InterpolationStart,
  InterpolationEnd,
  space,
  LineComment
} from './parser.terms';
import { moonscriptBuiltins, moonscriptStandardModules } from './constants';

const enum Ch {
  Newline = 10,
  Return = 13,
  Space = 32,
  Tab = 9,
  Comma = 44,
  Minus = 45,
  Dot = 46,
  Equals = 61,
  Greater = 62,
  At = 64,
  Backslash = 92,
  ParenOpen = 40,
  ParenClose = 41,
  BracketOpen = 91,
  BracketClose = 93,
  BraceOpen = 123,
  BraceClose = 125,
  SingleQuote = 39,
  DoubleQuote = 34,
  Bang = 33,
  Colon = 58
}

// Each context is either an indented block or an open bracket. A bracket keeps
// the indentation of the block around it.
// After a block closes, `dedented` is set until the next token, so that the
// line after the block can still end the statement that held the block.
class Context {
  hash: number;
  constructor(
    readonly parent: Context | null,
    readonly indent: number,
    readonly bracket: boolean,
    readonly dedented = false
  ) {
    this.hash =
      (parent ? (parent.hash + (parent.hash << 8)) | 0 : 0) + indent + (bracket ? 1 << 20 : 0) + (dedented ? 1 << 21 : 0);
  }

  withDedented(dedented: boolean) {
    return dedented == this.dedented ? this : new Context(this.parent, this.indent, this.bracket, dedented);
  }
}

const topContext = new Context(null, 0, false);

const openers = new Set<number>([ParenL, BracketL, BraceL, callParen, paramOpen, indexBracket, InterpolationStart]);
const closers = new Set<number>([ParenR, BracketR, BraceR, InterpolationEnd]);
const skipped = new Set<number>([lineSkip, space, LineComment, BlockComment]);

export const trackIndent = new ContextTracker<Context>({
  start: topContext,
  shift(context, term, stack, input) {
    if (skipped.has(term)) return context;
    context = context.withDedented(false);
    if (term == indent) {
      const text = (input as unknown as { read(from: number, to: number): string }).read(input.pos, stack.pos);
      return new Context(context, indentWidth(text.slice(text.lastIndexOf('\n') + 1)), false);
    }
    if (term == dedent) return (context.parent || context).withDedented(true);
    if (openers.has(term)) return new Context(context, context.indent, true);
    if (closers.has(term)) {
      let cx: Context = context;
      while (!cx.bracket && cx.parent) cx = cx.parent;
      return cx.parent || topContext;
    }
    return context;
  },
  hash: (context) => context.hash,
  strict: false
});

// MoonScript counts a tab as four spaces.
function width(ch: number) {
  return ch == Ch.Tab ? 4 : 1;
}

function indentWidth(text: string) {
  let n = 0;
  for (let i = 0; i < text.length; i++) n += width(text.charCodeAt(i));
  return n;
}

function isSpace(ch: number) {
  return ch == Ch.Space || ch == Ch.Tab;
}

function isLineBreak(ch: number) {
  return ch == Ch.Newline || ch == Ch.Return;
}

function isWordChar(ch: number) {
  return (ch >= 97 && ch <= 122) || (ch >= 65 && ch <= 90) || (ch >= 48 && ch <= 57) || ch == 95 || ch >= 0xa1;
}

function isWordStart(ch: number) {
  return isWordChar(ch) && !(ch >= 48 && ch <= 57);
}

function startsWord(input: InputStream, offset: number, word: string) {
  for (let i = 0; i < word.length; i++) if (input.peek(offset + i) != word.charCodeAt(i)) return false;
  return !isWordChar(input.peek(offset + word.length));
}

// A line that starts with `else` or `elseif` carries on the `if` or `switch`
// above it.
function continuesLine(input: InputStream, offset: number) {
  return startsWord(input, offset, 'else') || startsWord(input, offset, 'elseif');
}

// Runs at each line break. It decides whether the break ends a statement, opens
// an indented block, or joins the next line onto this one. It also closes
// indented blocks, with an empty token at the start of a line that is indented
// less than the current block, before a closing bracket that ends a block opened
// inside the bracket, and at the end of the file.
export const layout = new ExternalTokenizer(
  (input, stack) => {
    const cx = stack.context as Context;
    const next = input.next;
    if (isLineBreak(next)) {
      lineBreak(input, stack, cx);
      return;
    }
    if (next < 0) {
      if (!cx.bracket && cx.parent) input.acceptToken(dedent);
      else if (cx.dedented && stack.canShift(newline)) input.acceptToken(newline);
      return;
    }
    if (!cx.bracket && cx.parent && (next == Ch.ParenClose || next == Ch.BracketClose || next == Ch.BraceClose)) {
      for (let c: Context | null = cx; c; c = c.parent) {
        if (c.bracket) {
          input.acceptToken(dedent);
          return;
        }
      }
    }
    let depth = 0;
    for (let off = -1; ; off--) {
      const ch = input.peek(off);
      if (isSpace(ch)) depth += width(ch);
      else if (ch < 0 || isLineBreak(ch)) break;
      else return;
    }
    if (!cx.bracket && cx.parent && depth < cx.indent) input.acceptToken(dedent);
    // A comment after a block waits for the line after it, which may start with `else`.
    else if (next == Ch.Minus && input.peek(1) == Ch.Minus) return;
    else if (cx.dedented && !continuesLine(input, 0) && stack.canShift(newline)) input.acceptToken(newline);
  },
  { contextual: true }
);

function lineBreak(input: InputStream, stack: Stack, cx: Context) {
  if (input.next == Ch.Return) input.advance();
  if (input.next == Ch.Newline) input.advance();
  let depth = 0;
  while (isSpace(input.next)) {
    depth += width(input.next);
    input.advance();
  }
  const next = input.next;
  // Blank lines and lines holding only a comment don't change the indentation.
  if (isLineBreak(next) || (next == Ch.Minus && input.peek(1) == Ch.Minus)) {
    input.acceptToken(lineSkip);
  } else if (next < 0) {
    input.acceptToken(stack.canShift(newline) ? newline : lineSkip);
  } else if (continuesLine(input, 0)) {
    input.acceptToken(lineSkip);
  } else if (depth > cx.indent) {
    input.acceptToken(stack.canShift(indent) ? indent : lineSkip);
  } else {
    input.acceptToken(stack.canShift(newline) ? newline : lineSkip);
  }
}

const keywords = new Set([
  'and', 'break', 'class', 'continue', 'do', 'else', 'elseif', 'export', 'extends', 'false', 'for',
  'from', 'if', 'import', 'in', 'local', 'nil', 'not', 'or', 'return', 'self', 'super', 'switch',
  'then', 'true', 'unless', 'using', 'when', 'while', 'with'
]);

type Before = {
  // "start" for the start of a line, "operand" after a value, "callable" after
  // a name or bracket that could be called, and "operator" after anything else.
  kind: 'start' | 'operand' | 'callable' | 'operator';
  spaced: boolean;
};

// Looks back from the current position to see what comes before it on the line.
function before(input: InputStream): Before {
  let off = -1;
  while (isSpace(input.peek(off))) off--;
  const spaced = off < -1;
  const ch = input.peek(off);
  if (ch < 0 || isLineBreak(ch)) return { kind: 'start', spaced };
  if (isWordChar(ch)) {
    let start = off;
    while (isWordChar(input.peek(start - 1))) start--;
    let word = '';
    for (let i = start; i <= off; i++) word += String.fromCharCode(input.peek(i));
    const first = input.peek(start);
    if (first >= 48 && first <= 57) return { kind: 'operand', spaced };
    const prev = input.peek(start - 1);
    const isProperty = prev == Ch.Dot || prev == Ch.At || prev == Ch.Backslash;
    if (!isProperty && keywords.has(word)) {
      return { kind: ['true', 'false', 'nil'].includes(word) ? 'operand' : word == 'self' || word == 'super' ? 'callable' : 'operator', spaced };
    }
    return { kind: 'callable', spaced };
  }
  if (ch == Ch.ParenClose || ch == Ch.BracketClose || ch == Ch.At || ch == Ch.Bang) return { kind: 'callable', spaced };
  if (ch == Ch.BraceClose || ch == Ch.SingleQuote || ch == Ch.DoubleQuote) return { kind: 'callable', spaced };
  return { kind: 'operator', spaced };
}

// Looks for the bracket that closes the one at the current position and
// reports whether an arrow follows it, as in `(a, b) ->`.
function opensParams(input: InputStream) {
  let depth = 0;
  for (let off = 0; ; off++) {
    const ch = input.peek(off);
    if (ch < 0) return false;
    if (ch == Ch.SingleQuote || ch == Ch.DoubleQuote) {
      for (off++; ; off++) {
        const c = input.peek(off);
        if (c < 0) return false;
        if (c == Ch.Backslash) off++;
        else if (c == ch) break;
      }
    } else if (ch == Ch.Minus && input.peek(off + 1) == Ch.Minus) {
      while (input.peek(off + 1) >= 0 && !isLineBreak(input.peek(off + 1))) off++;
    } else if (ch == Ch.ParenOpen || ch == Ch.BracketOpen || ch == Ch.BraceOpen) {
      depth++;
    } else if (ch == Ch.ParenClose || ch == Ch.BracketClose || ch == Ch.BraceClose) {
      depth--;
      if (depth == 0) {
        off++;
        while (isSpace(input.peek(off))) off++;
        return (input.peek(off) == Ch.Minus || input.peek(off) == Ch.Equals) && input.peek(off + 1) == Ch.Greater;
      }
    }
  }
}

export const operators = new ExternalTokenizer((input) => {
  const next = input.next;
  const after = input.peek(1);
  switch (next) {
    case Ch.Minus: {
      // `f -1` passes -1 to f, while `f - 1` and `f-1` subtract.
      if (after == Ch.Minus || after == Ch.Equals || after == Ch.Greater) return;
      const b = before(input);
      if (b.kind == 'start' || b.kind == 'operator' || (b.kind == 'callable' && b.spaced && !isSpace(after)))
        input.acceptToken(unaryMinus, 1);
      return;
    }
    case Ch.ParenOpen: {
      const b = before(input);
      if (b.kind == 'callable' && !b.spaced) input.acceptToken(callParen, 1);
      else if (opensParams(input)) input.acceptToken(paramOpen, 1);
      return;
    }
    case Ch.BracketOpen: {
      if (after == Ch.BracketOpen || after == Ch.Equals) return;
      const b = before(input);
      if ((b.kind == 'callable' || b.kind == 'operand') && !b.spaced) input.acceptToken(indexBracket, 1);
      return;
    }
    case Ch.Colon: {
      // `:name` is short for `name: name` in a table.
      const prev = input.peek(-1);
      if (isWordStart(after) && (prev < 0 || isSpace(prev) || isLineBreak(prev) || prev == Ch.BraceOpen || prev == Ch.Comma || prev == Ch.ParenOpen))
        input.acceptToken(shorthandColon, 1);
      return;
    }
    case Ch.At: {
      if (after == Ch.At && isWordStart(input.peek(2))) input.acceptToken(atProp, 2);
      else if (isWordStart(after)) input.acceptToken(atProp, 1);
      return;
    }
  }
});

// Reads `[[ ... ]]` strings and `--[[ ... ]]` comments, with any number of
// `=` between the brackets. A string or comment without its closing brackets
// runs to the end of the file.
export const longBrackets = new ExternalTokenizer((input) => {
  let off = 0;
  let token = LongString;
  if (input.next == Ch.Minus && input.peek(1) == Ch.Minus) {
    off = 2;
    token = BlockComment;
  }
  if (input.peek(off) != Ch.BracketOpen) return;
  let level = 0;
  off++;
  while (input.peek(off) == Ch.Equals) {
    level++;
    off++;
  }
  if (input.peek(off) != Ch.BracketOpen) return;
  off++;
  // `[[x for x in *list] for list in *lists]` is a comprehension, so a short
  // `[[` with `for` inside on one line is read as brackets.
  if (token == LongString && level == 0 && comprehensionInside(input, off)) return;
  for (;;) {
    const ch = input.peek(off);
    if (ch < 0) break;
    off++;
    if (ch == Ch.BracketClose) {
      let n = 0;
      while (input.peek(off + n) == Ch.Equals) n++;
      if (n == level && input.peek(off + n) == Ch.BracketClose) {
        off += n + 1;
        break;
      }
    }
  }
  input.acceptToken(token, off);
});

function comprehensionInside(input: InputStream, off: number) {
  for (;; off++) {
    const ch = input.peek(off);
    if (ch < 0 || isLineBreak(ch) || (ch == Ch.BracketClose && input.peek(off + 1) == Ch.BracketClose)) return false;
    if (!isWordChar(input.peek(off - 1)) && startsWord(input, off, 'for')) return true;
  }
}

// A name is a definition when an assignment follows it, as in `total = 0` or
// `a, b = 1, 2`, but not `a == b`, `a.b = 1` or `a += 1`.
function assignedAfter(input: InputStream, off: number) {
  for (;;) {
    while (isSpace(input.peek(off))) off++;
    const ch = input.peek(off);
    if (ch == Ch.Equals) {
      const after = input.peek(off + 1);
      return after != Ch.Equals && after != Ch.Greater;
    }
    if (ch != Ch.Comma) return false;
    off++;
    while (isSpace(input.peek(off))) off++;
    if (input.peek(off) == Ch.At) {
      off++;
      if (input.peek(off) == Ch.At) off++;
    }
    if (!isWordStart(input.peek(off))) return false;
    while (isWordChar(input.peek(off))) off++;
  }
}

// Tells whether `do` comes later on the line, as in `for i = 1, n do i`.
function doLater(input: InputStream, off: number) {
  for (; ; off++) {
    const ch = input.peek(off);
    if (ch < 0 || isLineBreak(ch)) return false;
    if (!isWordChar(input.peek(off - 1)) && startsWord(input, off, 'do')) return true;
  }
}

// Skips a target such as `@a`, `t.x` or `t[i]`, and returns the offset after it.
function skipTarget(input: InputStream, off: number) {
  while (isSpace(input.peek(off))) off++;
  while (input.peek(off) == Ch.At) off++;
  if (!isWordStart(input.peek(off))) return -1;
  for (;;) {
    while (isWordChar(input.peek(off))) off++;
    const ch = input.peek(off);
    if (ch == Ch.Dot && isWordStart(input.peek(off + 1))) off++;
    else if (ch == Ch.BracketOpen) {
      let depth = 0;
      for (;; off++) {
        const c = input.peek(off);
        if (c < 0 || isLineBreak(c)) return -1;
        if (c == Ch.BracketOpen) depth++;
        else if (c == Ch.BracketClose && --depth == 0) break;
      }
      off++;
    } else return off;
  }
}

export const definitions = new ExternalTokenizer(
  (input, stack) => {
    if (input.next == Ch.Comma) {
      // In `-> @a, @b = 1, 2`, the comma joins the targets of the assignment.
      if (!stack.canShift(targetComma)) return;
      let off = 1;
      for (;;) {
        off = skipTarget(input, off);
        if (off < 0) return;
        while (isSpace(input.peek(off))) off++;
        const ch = input.peek(off);
        if (ch == Ch.Equals && input.peek(off + 1) != Ch.Equals && input.peek(off + 1) != Ch.Greater) break;
        if (ch != Ch.Comma) return;
        off++;
      }
      input.acceptToken(targetComma, 1);
      return;
    }
    if (!isWordStart(input.next) || isWordChar(input.peek(-1)) || input.peek(-1) == Ch.At) return;
    const prev = input.peek(-1);
    if (prev == Ch.Dot || prev == Ch.Backslash || prev == Ch.Colon) return;
    let off = 0;
    let word = '';
    while (isWordChar(input.peek(off))) word += String.fromCharCode(input.peek(off++));
    if (word == 'for') {
      if (stack.canShift(forDo) && doLater(input, off)) input.acceptToken(forDo, off);
      return;
    }
    if ((word == 'or' || word == 'and') && input.peek(off) == Ch.Equals && input.peek(off + 1) != Ch.Equals) {
      // `x or= 0` sets x when it is nil or false.
      if (stack.canShift(updateKeyword)) input.acceptToken(updateKeyword, off + 1);
      return;
    }
    if (keywords.has(word)) {
      // A keyword can be a key, as in `{then: 1}`.
      if (input.peek(off) == Ch.Colon && stack.canShift(keywordKey)) input.acceptToken(keywordKey, off);
      return;
    }
    if (assignedAfter(input, off)) {
      if (stack.canShift(defIdentifier)) input.acceptToken(defIdentifier, off);
      return;
    }
    // A builtin used as a key, as in `{type: 1}`, is a plain name.
    if (input.peek(off) == Ch.Colon) return;
    if (moonscriptBuiltins.has(word) && stack.canShift(builtinName)) input.acceptToken(builtinName, off);
    else if (moonscriptStandardModules.has(word) && stack.canShift(moduleName)) input.acceptToken(moduleName, off);
  },
  { contextual: true }
);
