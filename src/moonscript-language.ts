import {
  LRLanguage,
  foldNodeProp,
  foldInside,
  indentService,
  getIndentUnit
} from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { SyntaxNode } from '@lezer/common';
import { styleTags, tags as t } from '@lezer/highlight';
import { parser } from './parser';
import { moonscriptCompletionSource } from './completion';

// An indented block starts at the end of the line that opens it, so folding it
// hides everything after that line.
function foldBlock(node: SyntaxNode) {
  const last = node.lastChild;
  return last && last.to > node.from ? { from: node.from, to: last.to } : null;
}

export const moonscriptParser = parser.configure({
  props: [
    foldNodeProp.add({
      'Block ClassBody SwitchBody TableBlock ArgBlock': foldBlock,
      'TableExpression ListComprehension ArgList': foldInside,
      BlockComment: (node, state) => {
        const open = /^--\[=*\[/.exec(state.sliceDoc(node.from, node.from + 20));
        return open ? { from: node.from + open[0].length, to: node.to - open[0].length + 2 } : null;
      }
    }),
    styleTags({
      'if unless else elseif then switch when for while do return break continue in': t.controlKeyword,
      'class extends local export import from using': t.definitionKeyword,
      with: t.keyword,
      'and or not': t.operatorKeyword,
      'self super Self': t.self,
      'SelfMember/@ SelfMember/PropertyName': t.special(t.variableName),
      Boolean: t.bool,
      Nil: t.null,
      Number: t.number,
      String: t.string,
      Escape: t.escape,
      'InterpolationStart InterpolationEnd': t.special(t.brace),
      LineComment: t.lineComment,
      BlockComment: t.blockComment,
      VariableName: t.variableName,
      Builtin: t.standard(t.variableName),
      StandardModule: t.namespace,
      VariableDefinition: t.definition(t.variableName),
      'ClassDeclaration/VariableDefinition': t.definition(t.className),
      'ClassDeclaration/VariableName': t.className,
      PropertyName: t.propertyName,
      'PropertyDefinition ShorthandProperty/VariableName': t.definition(t.propertyName),
      'CallExpression/VariableName ImplicitCall/VariableName': t.function(t.variableName),
      'CallExpression/MemberExpression/PropertyName ImplicitCall/MemberExpression/PropertyName': t.function(t.propertyName),
      'MethodCall/PropertyName WithMember/PropertyName': t.function(t.propertyName),
      ArithOp: t.arithmeticOperator,
      BitOp: t.bitwiseOperator,
      CompareOp: t.compareOperator,
      ConcatOp: t.operator,
      UpdateOp: t.updateOperator,
      '=': t.definitionOperator,
      '-> =>': t.function(t.punctuation),
      '"#" "*" "^" "..."': t.operator,
      '"!" "\\\\" "."': t.derefOperator,
      ', ;': t.separator,
      ':': t.punctuation,
      '( )': t.paren,
      '[ ]': t.squareBracket,
      '{ }': t.brace
    })
  ]
});

/**
 * The MoonScript language, with a Lezer parser and the language data that
 * the editor reads: comments, brackets, indentation and completion.
 */
export const moonscriptLanguage = LRLanguage.define({
  name: 'moonscript',
  parser: moonscriptParser,
  languageData: {
    commentTokens: { line: '--', block: { open: '--[[', close: ']]' } },
    closeBrackets: { brackets: ['(', '[', '{', '"', "'"] },
    indentOnInput: /^\s*(else|elseif|when)\b/,
    autocomplete: moonscriptCompletionSource
  }
});

// Lines that end like these open an indented block on the next line.
const opensBlock = /(->|=>|[=:([{,]|\b(else|do|then))\s*(--.*)?$/;
const startsBlock = /^\s*(if|unless|elseif|for|while|switch|when|with|class)\b(?!.*\bthen\b)/;

function indentOf(text: string, unit: number) {
  return /^\s*/.exec(text)![0].replace(/\t/g, ' '.repeat(unit)).length;
}

/**
 * Indentation follows the line before: one level deeper after a line that
 * opens a block, and one level back for a closing bracket. A line that starts
 * with `else`, `elseif` or `when` lines up with the `if` or `when` above it.
 */
export function moonscriptIndent(state: EditorState, pos: number): number | null {
  const line = state.doc.lineAt(pos);
  const unit = getIndentUnit(state);
  let prev = line.number - 1;
  while (prev >= 1 && /^\s*(--.*)?$/.test(state.doc.line(prev).text)) prev--;
  if (prev < 1) return 0;
  const before = state.doc.line(prev).text;
  const base = indentOf(before, unit);
  const after = state.sliceDoc(pos, line.to);

  const keyword = /^\s*(else|elseif|when)\b/.exec(after);
  if (keyword) {
    const openers = keyword[1] == 'when' ? /^\s*(when|switch)\b/ : /^\s*(if|unless|elseif|when)\b/;
    let limit = base;
    for (let n = prev; n >= 1; n--) {
      const text = state.doc.line(n).text;
      if (/^\s*(--.*)?$/.test(text)) continue;
      const indent = indentOf(text, unit);
      if (indent > limit) continue;
      limit = indent;
      const opener = openers.exec(text);
      if (opener) return opener[1] == 'switch' ? indent + unit : indent;
    }
    return base;
  }

  let indent = opensBlock.test(before) || startsBlock.test(before) ? base + unit : base;
  if (/^\s*[\])}]/.test(after)) indent = Math.max(0, indent - unit);
  return indent;
}

export const moonscriptIndentService = indentService.of((context, pos) => moonscriptIndent(context.state, pos));
