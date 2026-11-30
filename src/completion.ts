import {
  Completion,
  CompletionContext,
  CompletionResult,
  snippetCompletion
} from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import { EditorState, Text } from '@codemirror/state';
import { SyntaxNode } from '@lezer/common';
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

// `name\\upper!` calls a method, and the string library's functions are the most common methods.
const stringMethods: Completion[] = moduleMembers.string.map((option) => ({
  ...option,
  type: 'method',
  detail: 'string method'
}));

const noCompletion = new Set(['String', 'LineComment', 'BlockComment']);

/** Tells whether `pos` is inside a string or a comment. */
function inStringOrComment(state: EditorState, pos: number): boolean {
  for (let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
    if (!noCompletion.has(node.name)) continue;
    if (pos < node.to) return true;
    // At the end of a string or comment, the cursor is still inside it if it
    // has no closing quote or bracket yet, and always after a line comment.
    const text = state.doc.sliceString(node.from, node.to);
    if (node.name == 'LineComment') return true;
    if (node.name == 'BlockComment') return !/\]=*\]$/.test(text) || text.length < 6;
    if (/^\[=*\[/.test(text)) return !/\]=*\]$/.test(text) || text.length < 4;
    return text.length < 2 || text[text.length - 1] != text[0] || /\\$/.test(text.slice(0, -1).replace(/\\\\/g, ''));
  }
  return false;
}

/** The indent of a line, or -1 for a blank line or a line holding only a comment. */
function indentOf(doc: Text, lineNumber: number): number {
  const text = doc.line(lineNumber).text;
  return /^\s*(--.*)?$/.test(text) ? -1 : text.search(/\S/);
}

/**
 * Tells whether a name declared at `from` can be used at `pos`. MoonScript
 * scopes follow the indentation, so a variable can be used further down its
 * own block, and a parameter in the block below its line.
 */
function inIndentScope(doc: Text, from: number, kind: 'variable' | 'parameter', pos: number): boolean {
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

// The nodes that give the names declared inside them a scope of their own.
const blockScopes = new Set(['Program', 'Block', 'ClassBody']);
const inlineScopes = new Set([
  'Function', 'IfExpression', 'ForExpression', 'WhileExpression', 'WithExpression', 'WhenClause', 'ElseClause'
]);
// The parts of these nodes that declare names for the block below them.
const heads = new Set(['ParamList', 'ForExpression', 'IfExpression', 'WhileExpression', 'WithExpression']);

type Scope =
  | { kind: 'variable' | 'parameter'; from: number }
  | { kind: 'range'; from: number; to: number };

/**
 * Works out where a name can be used. Loop variables in a comprehension can
 * be used anywhere in it, and names declared in a body on the same line as
 * its `->` or `then` only on that line.
 */
function scopeOf(def: SyntaxNode): Scope | null {
  for (let node: SyntaxNode | null = def.parent, child = def; node; child = node, node = node.parent) {
    if (node.name == 'CompFor') {
      const owner = node.parent!;
      if (owner.name == 'ListComprehension' || owner.name == 'TableExpression') return { kind: 'range', from: owner.from, to: owner.to };
      // In `total += x for x in *list`, the loop variable belongs to the statement before the `for`.
      const statement = node.prevSibling;
      return { kind: 'range', from: statement ? statement.from : node.from, to: node.to };
    }
    if (heads.has(node.name) && (child == def || child.name == 'TableExpression')) {
      const owner = node.name == 'ParamList' ? node.parent! : node;
      return { kind: 'parameter', from: owner.from };
    }
    if (blockScopes.has(node.name)) return { kind: 'variable', from: def.from };
    if (inlineScopes.has(node.name)) return { kind: 'range', from: node.from, to: node.to };
  }
  return null;
}

// In `{a, :b, c: d} = t`, `(({:x, :y}) ->)` and `for {k, v} in *pairs`, the
// table holds the names it declares.
function patternNames(table: SyntaxNode): SyntaxNode[] {
  const names: SyntaxNode[] = [];
  for (let child = table.firstChild; child; child = child.nextSibling) {
    if (child.name == 'VariableName') names.push(child);
    else if (child.name == 'ShorthandProperty') names.push(...child.getChildren('VariableName'));
    else if (child.name == 'Property' && child.lastChild?.name == 'VariableName') names.push(child.lastChild);
    else if (child.name == 'TableExpression') names.push(...patternNames(child));
  }
  return names;
}

function isPattern(table: SyntaxNode): boolean {
  const parent = table.parent;
  if (!parent) return false;
  if (parent.name == 'ParamList' || parent.name == 'ForExpression' || parent.name == 'TableExpression' && isPattern(parent)) return true;
  if (parent.name != 'Assignment') return false;
  for (let sibling = table.nextSibling; sibling; sibling = sibling.nextSibling) if (sibling.name == '=') return true;
  return false;
}

function completionType(def: SyntaxNode): string {
  if (def.parent?.name == 'ClassDeclaration') return 'class';
  const next = def.nextSibling;
  if (next?.name == '=' && next.nextSibling?.name == 'Function') return 'function';
  return 'variable';
}

/**
 * The names declared in the file that are in scope at `pos`: variables,
 * functions, classes, imports, parameters and loop variables.
 */
function localCompletions(state: EditorState, pos: number): Completion[] {
  const doc = state.doc;
  const seen = new Set<string>();
  const options: Completion[] = [];
  const consider = (def: SyntaxNode, type: string) => {
    const scope = scopeOf(def);
    if (!scope) return;
    if (scope.kind == 'range') {
      if (pos < scope.from || pos > scope.to || (def.from <= pos && pos <= def.to)) return;
    } else if (def.to > pos || !inIndentScope(doc, scope.from, scope.kind, pos)) {
      return;
    }
    const label = doc.sliceString(def.from, def.to);
    if (seen.has(label)) return;
    seen.add(label);
    options.push({ label, type });
  };
  syntaxTree(state).iterate({
    enter: (node) => {
      if (node.name == 'VariableDefinition') consider(node.node, completionType(node.node));
      else if (node.name == 'TableExpression' && isPattern(node.node)) {
        for (const name of patternNames(node.node)) consider(name, 'variable');
        return false;
      }
      return undefined;
    }
  });
  return options;
}

function enclosingClass(state: EditorState, pos: number): SyntaxNode | null {
  for (let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
    if (node.name == 'ClassDeclaration') return node;
  }
  return null;
}

/**
 * The members of the class around `pos`: methods and fields in the class
 * body, and fields assigned with `@name =` or `@@name =` or set from a
 * `(@name) =>` parameter.
 */
function classMemberCompletions(state: EditorState, pos: number): Completion[] {
  const cls = enclosingClass(state, pos);
  const body = cls?.getChild('ClassBody');
  if (!body) return [];
  const doc = state.doc;
  const members = new Map<string, Completion>();
  for (const line of body.getChildren('ImplicitObject')) {
    for (const prop of line.getChildren('Property')) {
      const key = prop.firstChild;
      if (!key) continue;
      // `@name: 0` in the body belongs to the class, so methods read it as `@@name`.
      if (key.name != 'SelfMember' && key.name != 'PropertyDefinition') continue;
      const label = '@' + doc.sliceString(key.from, key.to);
      if (label == '@new') continue;
      members.set(label, { label, type: prop.getChild('Function') ? 'method' : 'property' });
    }
  }
  syntaxTree(state).iterate({
    from: body.from,
    to: body.to,
    enter: (node) => {
      if (node.name != 'SelfMember') return;
      const parent = node.node.parent;
      const assigned = (parent?.name == 'Assignment' || parent?.name == 'Update') && parent.firstChild?.from == node.from;
      if (!assigned && parent?.name != 'ParamList') return;
      const label = doc.sliceString(node.from, node.to);
      if (/^@@?\w+$/.test(label) && !members.has(label)) members.set(label, { label, type: 'property' });
    }
  });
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
        ...classMemberCompletions(context.state, context.pos)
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
