import {
  Completion,
  CompletionContext,
  CompletionResult,
  snippetCompletion
} from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import { EditorState, Text } from '@codemirror/state';
import { definitionKind } from './definitions';
import {
  moonscriptKeywords,
  moonscriptAtoms,
  moonscriptBuiltins,
  moonscriptStandardModules
} from './constants';

const keywordCompletions: Completion[] = Array.from(moonscriptKeywords).map((word) => ({
  label: word,
  type: 'keyword',
  boost: 1
}));

const atomCompletions: Completion[] = Array.from(moonscriptAtoms).map((word) => ({
  label: word,
  type: 'atom',
  boost: 2
}));

const builtinCompletions: Completion[] = Array.from(moonscriptBuiltins).map((word) => ({
  label: word,
  type: 'function',
  detail: 'Lua/MoonScript builtin',
  boost: 2
}));

const moduleCompletions: Completion[] = Array.from(moonscriptStandardModules).map((word) => ({
  label: word,
  type: 'namespace',
  detail: 'Standard module',
  boost: 3
}));

const snippetCompletions: Completion[] = [
  snippetCompletion('class ${ClassName}\n  new: (@${param}) =>\n    ${cursor}', {
    label: 'class',
    detail: 'MoonScript class definition',
    type: 'snippet',
    boost: 5
  }),
  snippetCompletion('class ${ClassName} extends ${Parent}\n  new: (@${param}) =>\n    super!\n    ${cursor}', {
    label: 'class extends',
    detail: 'Class inheritance definition',
    type: 'snippet',
    boost: 5
  }),
  snippetCompletion('(${args}) ->\n  ${cursor}', {
    label: 'fn ->',
    detail: 'Anonymous function',
    type: 'snippet',
    boost: 4
  }),
  snippetCompletion('(${args}) =>\n  ${cursor}', {
    label: 'fn =>',
    detail: 'Bound function (self)',
    type: 'snippet',
    boost: 4
  }),
  snippetCompletion('${name} = (${args}) ->\n  ${cursor}', {
    label: 'function',
    detail: 'Named function definition',
    type: 'snippet',
    boost: 4
  }),
  snippetCompletion('if ${condition}\n  ${cursor}', {
    label: 'if',
    detail: 'Conditional block',
    type: 'snippet',
    boost: 4
  }),
  snippetCompletion('if ${condition}\n  ${cursor}\nelse\n  ', {
    label: 'if else',
    detail: 'Conditional with else branch',
    type: 'snippet',
    boost: 4
  }),
  snippetCompletion('unless ${condition}\n  ${cursor}', {
    label: 'unless',
    detail: 'Negated conditional block',
    type: 'snippet',
    boost: 4
  }),
  snippetCompletion('while ${condition}\n  ${cursor}', {
    label: 'while',
    detail: 'While loop',
    type: 'snippet',
    boost: 4
  }),
  snippetCompletion('for ${i} = ${1}, ${n}\n  ${cursor}', {
    label: 'for =',
    detail: 'Numeric for loop',
    type: 'snippet',
    boost: 4
  }),
  snippetCompletion('switch ${expr}\n  when ${val1}\n    ${cursor}\n  else\n    ', {
    label: 'switch',
    detail: 'Switch/when pattern match',
    type: 'snippet',
    boost: 4
  }),
  snippetCompletion('with ${object}\n  .${property} = ${value}\n  ${cursor}', {
    label: 'with',
    detail: 'With expression block',
    type: 'snippet',
    boost: 4
  }),
  snippetCompletion('for ${item} in *${list}\n  ${cursor}', {
    label: 'for in *',
    detail: 'List iteration loop',
    type: 'snippet',
    boost: 4
  }),
  snippetCompletion('for ${k}, ${v} in pairs ${tbl}\n  ${cursor}', {
    label: 'for in pairs',
    detail: 'Table key-value iteration',
    type: 'snippet',
    boost: 4
  }),
  snippetCompletion('import ${name} from ${module}', {
    label: 'import from',
    detail: 'MoonScript import',
    type: 'snippet',
    boost: 4
  })
];

const moduleMembers: Record<string, Completion[]> = {
  math: [
    'abs', 'acos', 'asin', 'atan', 'ceil', 'cos', 'deg', 'exp', 'floor',
    'fmod', 'log', 'max', 'maxinteger', 'min', 'mininteger', 'modf', 'rad',
    'random', 'randomseed', 'sin', 'sqrt', 'tan', 'tointeger', 'type', 'ult',
    'pi', 'huge'
  ].map((name) => ({ label: name, type: 'function', detail: 'math library' })),

  string: [
    'byte', 'char', 'dump', 'find', 'format', 'gmatch', 'gsub', 'len',
    'lower', 'match', 'pack', 'packsize', 'rep', 'reverse', 'sub', 'unpack',
    'upper'
  ].map((name) => ({ label: name, type: 'function', detail: 'string library' })),

  table: [
    'concat', 'insert', 'move', 'pack', 'remove', 'sort', 'unpack'
  ].map((name) => ({ label: name, type: 'function', detail: 'table library' })),

  io: [
    'close', 'flush', 'input', 'lines', 'open', 'output', 'popen', 'read',
    'tmpfile', 'type', 'write', 'stdin', 'stdout', 'stderr'
  ].map((name) => ({ label: name, type: 'function', detail: 'io library' })),

  os: [
    'clock', 'date', 'difftime', 'execute', 'exit', 'getenv', 'remove',
    'rename', 'setlocale', 'time', 'tmpname'
  ].map((name) => ({ label: name, type: 'function', detail: 'os library' })),

  coroutine: [
    'close', 'create', 'resume', 'running', 'status', 'wrap', 'yield', 'isyieldable'
  ].map((name) => ({ label: name, type: 'function', detail: 'coroutine library' })),

  utf8: [
    'char', 'charpattern', 'codepoint', 'codes', 'len', 'offset'
  ].map((name) => ({ label: name, type: 'function', detail: 'utf8 library' }))
};

// `name\upper!` calls a method, and the string library's functions are the most common methods.
const stringMethods: Completion[] = moduleMembers.string.map((option) => ({
  ...option,
  type: 'method',
  detail: 'string method'
}));

/**
 * Tells whether `pos` is inside a string or a comment. The tokenizer reads
 * one line at a time, so a token ending at `pos` is still open if it is a
 * line comment, or a long string or block comment without its closing `]]`.
 * A quoted string that isn't closed yet isn't a token, so the line is
 * scanned for open quotes as well.
 */
function inStringOrComment(state: EditorState, pos: number): boolean {
  const node = syntaxTree(state).resolveInner(pos, -1);
  if (/^(comment|string)/.test(node.name) && node.from < pos) {
    if (pos < node.to) return true;
    const token = state.doc.sliceString(node.from, node.to);
    const lineComment = /^--(?!\[=*\[)/.test(token);
    if (lineComment || !/(\]=*\]|["'`])$/.test(token)) return true;
  }

  const line = state.doc.lineAt(pos);
  const text = line.text.slice(0, pos - line.from);
  let quote: string | null = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }
    const long = /^(--)?\[(=*)\[/.exec(text.slice(i));
    if (long) {
      const close = text.indexOf(']' + long[2] + ']', i + long[0].length);
      if (close === -1) return true;
      i = close + long[2].length + 1;
      continue;
    }
    if (text.startsWith('--', i)) return true;
  }
  return quote !== null;
}

/** The indent of a line, or -1 for a blank line. */
function indentOf(doc: Text, lineNumber: number): number {
  return doc.line(lineNumber).text.search(/\S/);
}

/**
 * Tells whether a name declared at `from` can be used at `pos`. MoonScript
 * scopes follow the indentation, so a variable can be used further down its
 * own block, and a parameter in the block below its line.
 */
function inScope(doc: Text, from: number, kind: 'variable' | 'parameter', pos: number): boolean {
  const declLine = doc.lineAt(from);
  const posLine = doc.lineAt(pos);
  if (declLine.number === posLine.number) return true;

  const indent = indentOf(doc, declLine.number);
  const outside = (lineIndent: number) => (kind === 'parameter' ? lineIndent <= indent : lineIndent < indent);
  for (let n = declLine.number + 1; n < posLine.number; n++) {
    const lineIndent = indentOf(doc, n);
    if (lineIndent !== -1 && outside(lineIndent)) return false;
  }
  const posIndent = /^\s*/.exec(posLine.text.slice(0, pos - posLine.from))![0].length;
  return !outside(posIndent);
}

/**
 * The names declared before `pos` that are in scope there: variables,
 * functions, classes, imports, parameters and loop variables.
 */
function localCompletions(state: EditorState, pos: number): Completion[] {
  const doc = state.doc;
  const seen = new Set<string>();
  const options: Completion[] = [];
  syntaxTree(state).iterate({
    to: pos,
    enter: (node) => {
      if (node.name !== 'variableName.definition' || node.to >= pos) return;
      const line = doc.lineAt(node.from);
      const kind = definitionKind(line.text, node.from - line.from, node.to - line.from);
      if (!kind || !inScope(doc, node.from, kind, pos)) return;

      const label = doc.sliceString(node.from, node.to);
      if (seen.has(label)) return;
      seen.add(label);

      const before = line.text.slice(0, node.from - line.from);
      const after = line.text.slice(node.to - line.from);
      let type = 'variable';
      if (/\bclass\s+$/.test(before)) type = 'class';
      else if (/^\s*=\s*(\([^)]*\)\s*)?[-=]>/.test(after)) type = 'function';
      options.push({ label, type });
    }
  });
  return options;
}

/**
 * The members of the class around `pos`: methods and fields in the class
 * body, and fields assigned with `@name =` or `@@name =`.
 */
function classMemberCompletions(doc: Text, pos: number): Completion[] {
  const posLine = doc.lineAt(pos);
  let classLine = 0;
  let classIndent = /^\s*/.exec(posLine.text.slice(0, pos - posLine.from))![0].length;
  for (let n = posLine.number; n >= 1; n--) {
    const lineIndent = indentOf(doc, n);
    if (lineIndent === -1 || lineIndent >= classIndent) continue;
    classIndent = lineIndent;
    if (/^\s*(export\s+)?class\b/.test(doc.line(n).text)) {
      classLine = n;
      break;
    }
  }
  if (!classLine) return [];

  let lastLine = classLine;
  while (lastLine < doc.lines) {
    const lineIndent = indentOf(doc, lastLine + 1);
    if (lineIndent !== -1 && lineIndent <= classIndent) break;
    lastLine++;
  }

  const members = new Map<string, Completion>();
  let bodyIndent = -1;
  for (let n = classLine + 1; n <= lastLine; n++) {
    const text = doc.line(n).text;
    const lineIndent = indentOf(doc, n);
    if (lineIndent === -1) continue;
    if (bodyIndent === -1) bodyIndent = lineIndent;
    // `name: =>` is a method, and `@name: 0` in the body belongs to the class, so methods read it as `@@name`.
    const key = /^\s*(@?)([a-zA-Z_]\w*):(.*)/.exec(text);
    if (key && lineIndent === bodyIndent && key[2] !== 'new') {
      const label = (key[1] ? '@@' : '@') + key[2];
      const isMethod = /^\s*(\([^)]*\)\s*)?[-=]>/.test(key[3]);
      members.set(label, { label, type: isMethod ? 'method' : 'property' });
    }
    for (const field of text.matchAll(/(@@?[a-zA-Z_]\w*)\s*=(?!=)/g)) {
      if (!members.has(field[1])) members.set(field[1], { label: field[1], type: 'property' });
    }
  }
  return Array.from(members.values());
}

/**
 * Autocompletion source provider for MoonScript.
 */
export function moonscriptCompletionSource(context: CompletionContext): CompletionResult | null {
  if (inStringOrComment(context.state, context.pos)) return null;

  const dotMatch = context.matchBefore(/([a-zA-Z_]\w*)\.\w*$/);
  if (dotMatch) {
    const moduleName = dotMatch.text.split('.')[0];
    if (moduleMembers[moduleName]) {
      const from = dotMatch.from + moduleName.length + 1;
      return {
        from,
        options: moduleMembers[moduleName],
        validFor: /^\w*$/
      };
    }
  }

  const methodMatch = context.matchBefore(/[\w)\]"'!]\\\w*$/);
  if (methodMatch) {
    return {
      from: methodMatch.from + methodMatch.text.indexOf('\\') + 1,
      options: stringMethods,
      validFor: /^\w*$/
    };
  }

  const selfMatch = context.matchBefore(/@@?\w*$/);
  if (selfMatch) {
    return {
      from: selfMatch.from,
      options: [
        { label: '@', type: 'property', detail: 'self' },
        { label: '@@', type: 'property', detail: 'class' },
        ...classMemberCompletions(context.state.doc, context.pos)
      ],
      validFor: /^@@?\w*$/
    };
  }

  const word = context.matchBefore(/[a-zA-Z_]\w*$/);
  if (!word && !context.explicit) return null;

  const from = word ? word.from : context.pos;

  const docCompletions = localCompletions(context.state, from);

  const allCompletions: Completion[] = [
    ...snippetCompletions,
    ...keywordCompletions,
    ...atomCompletions,
    ...builtinCompletions,
    ...moduleCompletions,
    ...docCompletions
  ];

  return {
    from,
    options: allCompletions,
    validFor: /^[a-zA-Z_]\w*$/
  };
}
