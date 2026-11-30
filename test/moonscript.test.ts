import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EditorState } from '@codemirror/state';
import { CompletionContext } from '@codemirror/autocomplete';
import { ensureSyntaxTree, foldable, getIndentation, syntaxTree, IndentContext } from '@codemirror/language';
import { highlightTree, tagHighlighter, tags as t } from '@lezer/highlight';
import { EditorView } from '@codemirror/view';
import {
  moonscript,
  moonscriptLanguage,
  moonscriptCompletionSource,
  moonscriptLintSource
} from '../src/index';

// `|` marks the cursor.
function complete(source: string, explicit = false) {
  const pos = source.indexOf('|');
  const doc = source.slice(0, pos) + source.slice(pos + 1);
  let state = EditorState.create({ doc, extensions: [moonscriptLanguage] });
  // EditorState.create only parses for a short time, so finish the parse first.
  ensureSyntaxTree(state, doc.length, 5000);
  state = state.update({}).state;
  return moonscriptCompletionSource(new CompletionContext(state, pos, explicit));
}

function labels(source: string, explicit = false) {
  return (complete(source, explicit)?.options ?? []).map((opt) => opt.label);
}

describe('MoonScript Language Support Plugin', () => {
  describe('Plugin Extension Factory', () => {
    it('creates a LanguageSupport instance', () => {
      const support = moonscript();
      assert.ok(support);
      assert.equal(support.language, moonscriptLanguage);
    });

    it('instantiates with linter configuration enabled', () => {
      const support = moonscript({ linter: true });
      assert.ok(support);
      assert.ok(support.support);
    });
  });

  describe('Autocompletion Provider', () => {
    it('provides completion options for words', () => {
      assert.ok(labels('cl|').includes('class'));
    });

    it('provides dot completion for standard module methods', () => {
      const result = labels('math.|', true);
      assert.ok(result.includes('floor'));
      assert.ok(result.includes('ceil'));
    });

    it('provides instance completions for @ prefix', () => {
      const result = labels('@|', true);
      assert.ok(result.includes('@'));
      assert.ok(result.includes('@@'));
    });
  });

  describe('Scoped Autocompletion', () => {

    it('offers names declared earlier in the file', () => {
      const options = complete('total = 0\nclass Point\nsquare = (x) -> x * x\nto|')!.options;
      assert.equal(options.find((opt) => opt.label === 'total')?.type, 'variable');
      assert.equal(options.find((opt) => opt.label === 'Point')?.type, 'class');
      assert.equal(options.find((opt) => opt.label === 'square')?.type, 'function');
    });

    it('offers parameters and loop variables only inside their block', () => {
      const source = 'add = (left, right) ->\n  for item in *right\n    i|\n  l\nx';
      assert.ok(labels(source).includes('left'));
      assert.ok(labels(source).includes('item'));

      const after = 'add = (left, right) ->\n  for item in *right\n    print item\n  |';
      assert.ok(labels(after, true).includes('left'));
      assert.ok(!labels(after, true).includes('item'));

      const outside = 'add = (left, right) ->\n  left + right\n|';
      assert.ok(labels(outside, true).includes('add'));
      assert.ok(!labels(outside, true).includes('left'));
    });

    it('offers variables only inside the block that declares them', () => {
      const source = 'f = ->\n  inner = 1\n  in|';
      assert.ok(labels(source).includes('inner'));

      const later = 'f = ->\n  inner = 1\ng = ->\n  in|';
      assert.ok(!labels(later).includes('inner'));
    });

    it('leaves out names declared later and words that are only used', () => {
      const result = labels('print undeclared\nfi|\nfinal = 1');
      assert.ok(!result.includes('final'));
      assert.ok(!result.includes('undeclared'));
    });

    it('offers names from import, local and for', () => {
      const result = labels('import insert, remove from table\nlocal count\nfor i = 1, 3\n  |', true);
      assert.ok(result.includes('insert'));
      assert.ok(result.includes('remove'));
      assert.ok(result.includes('count'));
      assert.ok(result.includes('i'));
    });

    it('offers nothing inside strings and comments', () => {
      assert.equal(complete('x = "to|"'), null);
      assert.equal(complete('x = "unclosed to|'), null);
      assert.equal(complete('x = 1 -- to|'), null);
      assert.equal(complete('--[[\n  to|\n]]'), null);
      assert.equal(complete('s = [[\nto|'), null);
      assert.ok(complete('x = "done" .. to|'));
    });

    it('offers the members of the enclosing class after @', () => {
      const source = [
        'class Counter',
        '  @instances: 0',
        '  new: (start) =>',
        '    @count = start',
        '  increment: =>',
        '    @|'
      ].join('\n');
      const options = complete(source, true)!.options;
      assert.equal(options.find((opt) => opt.label === '@increment')?.type, 'method');
      assert.ok(options.some((opt) => opt.label === '@count'));
      assert.ok(options.some((opt) => opt.label === '@@instances'));
      assert.ok(!options.some((opt) => opt.label === '@new'));
    });


    it('offers the names in a destructured parameter or loop', () => {
      assert.ok(labels('new: ({:x, :y}) =>\n  |', true).includes('y'));
      assert.ok(labels('for {a, b} in *pairs\n  |', true).includes('b'));
      assert.ok(labels('{:hour, :minute} = t\n|', true).includes('minute'));
    });

    it('offers comprehension variables only inside the comprehension', () => {
      assert.ok(labels('doubled = [ite| * 2 for item in *list]').includes('item'));
      assert.ok(!labels('doubled = [item * 2 for item in *list]\nit|').includes('item'));
      assert.ok(labels('total += v| for v in *list').includes('v'));
    });

    it('offers the parameters of a one-line function only on its line', () => {
      assert.ok(labels('square = (x) -> x * |', true).includes('x'));
      assert.ok(!labels('square = (x) -> x * x\ny = |', true).includes('x'));
    });

    it('offers fields set from constructor parameters after @', () => {
      const source = ['class Point', '  new: (@x, @y) =>', '  norm: =>', '    @|'].join('\n');
      const result = labels(source, true);
      assert.ok(result.includes('@x'));
      assert.ok(result.includes('@norm'));
    });

    it('offers string methods after a backslash', () => {
      const result = complete('name = "moon"\nname\\up|');
      assert.ok(result);
      assert.equal(result.from, 'name = "moon"\nname\\'.length);
      assert.ok(result.options.some((opt) => opt.label === 'upper'));
    });

    it('offers the Lua 5.5 utf8 library and snippets for common blocks', () => {
      assert.ok(labels('utf8.|', true).includes('codepoint'));
      const result = labels('wh|');
      assert.ok(result.includes('while'));
      assert.ok(result.includes('if'));
      assert.ok(result.includes('function'));
    });
  });


  describe('Syntax tree features', () => {
    function parsed(doc: string) {
      let state = EditorState.create({ doc, extensions: [moonscript()] });
      ensureSyntaxTree(state, doc.length, 5000);
      return state.update({}).state;
    }

    it('highlights keywords, definitions, calls and self members', () => {
      const doc = 'class Point\n  new: (@x) =>\n    show "made", @x';
      const state = parsed(doc);
      const highlighter = tagHighlighter([
        { tag: t.definitionKeyword, class: 'definition-keyword' },
        { tag: t.definition(t.className), class: 'class-definition' },
        { tag: t.function(t.variableName), class: 'call' },
        { tag: t.special(t.variableName), class: 'self' },
        { tag: t.string, class: 'string' }
      ]);
      const classes: Record<string, string> = {};
      highlightTree(syntaxTree(state), highlighter, (from, to, cls) => {
        classes[doc.slice(from, to)] = cls;
      });
      assert.equal(classes['class'], 'definition-keyword');
      assert.equal(classes['Point'], 'class-definition');
      assert.equal(classes['show'], 'call');
      assert.equal(classes['x'], 'self');
      assert.equal(classes['"made"'], 'string');
    });

    it('highlights builtins and standard modules', () => {
      const doc = 'print math.floor x\nt = {type: 1}\nlocal type';
      const state = parsed(doc);
      const highlighter = tagHighlighter([
        { tag: t.standard(t.variableName), class: 'builtin' },
        { tag: t.namespace, class: 'namespace' }
      ]);
      const found: string[] = [];
      highlightTree(syntaxTree(state), highlighter, (from, to, cls) => {
        found.push(`${doc.slice(from, to)}:${cls}`);
      });
      assert.deepEqual(found, ['print:builtin', 'math:namespace']);
    });

    it('folds indented blocks and tables', () => {
      const doc = 'f = ->\n  a = 1\n  a\nt = {\n  1, 2\n}';
      const state = parsed(doc);
      assert.deepEqual(foldable(state, 0, 6), { from: 6, to: 'f = ->\n  a = 1\n  a'.length });
      const tableLine = state.doc.line(4);
      assert.ok(foldable(state, tableLine.from, tableLine.to));
    });

    it('indents after a line that opens a block and lines up else with its if', () => {
      const doc = 'if a\n  b\n  else';
      const state = parsed(doc);
      const context = new IndentContext(state);
      assert.equal(getIndentation(context, 'if a\n'.length), 2);
      assert.equal(getIndentation(context, 'if a\n  b\n'.length), 0);
    });
  });

  describe('Syntax Diagnostics Linter', () => {
    it('detects unclosed quotes and unmatched brackets', () => {
      const state = EditorState.create({
        doc: 'x = "unclosed quote\nfn(1, 2',
        extensions: [moonscript()]
      });

      // The lint source only reads the view's state, and a real EditorView needs a DOM.
      const view = { state } as EditorView;
      const diagnostics = moonscriptLintSource(view);

      assert.ok(diagnostics.length > 0);
      assert.ok(diagnostics.some((d) => d.message.includes('Unclosed double-quoted')));
      assert.ok(diagnostics.some((d) => d.message.includes('Unclosed opening bracket')));
    });
  });
});
