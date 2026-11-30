const name = '[a-zA-Z_]\\w*';

// The names on the left of `a, b = 1, 2`, but not `t.a = 1`, `t[a] = 1` or `a == b`.
const assignedBefore = new RegExp(`^\\s*(${name}\\s*,\\s*)*$`);
const assignedAfter = new RegExp(`^\\s*(,\\s*${name}\\s*)*=(?!=)`);
// `local a, b`, `export a`, `class Point` and `import insert, remove from table`
const declaredBefore = new RegExp(`(^\\s*(local|export|import)|\\bclass)\\s+(${name}\\s*,\\s*)*$`);
// The loop variables in `for k, v in pairs t` and `for i = 1, 10`
const loopBefore = new RegExp(`\\bfor\\s+(${name}\\s*,\\s*)*$`);
// The parameters in `(a, b = 1) ->`
const paramBefore = /\(\s*([^()]*,\s*)?$/;
const paramAfter = /^[^()]*\)\s*[-=]>/;

/**
 * Tells whether the name from `start` to `end` of `line` declares something.
 * A `parameter` (of a function or a for loop) belongs to the indented block
 * below its line. A `variable` (assigned, local, exported, imported or a
 * class) belongs to the block its line is in.
 */
export function definitionKind(line: string, start: number, end: number): 'variable' | 'parameter' | null {
  const before = line.slice(0, start);
  const after = line.slice(end);
  if (loopBefore.test(before)) return 'parameter';
  if (paramBefore.test(before) && paramAfter.test(after)) return 'parameter';
  if (assignedBefore.test(before) && assignedAfter.test(after)) return 'variable';
  if (declaredBefore.test(before)) return 'variable';
  return null;
}
