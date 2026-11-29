# codemirror-lang-moonscript

> Full, feature-rich MoonScript language support plugin for [CodeMirror 6](https://codemirror.net/).

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![CodeMirror 6](https://img.shields.io/badge/CodeMirror-6.x-purple.svg)](https://codemirror.net/)

## Features

- 🌳 **Lezer Grammar**: A full syntax tree for MoonScript, with indentation-based blocks, classes, comprehensions, `switch`, `with`, implicit calls and tables, and statement decorators such as `return x if y`. It parses all of the published Exercism solutions without errors.
- 🎨 **Syntax Highlighting**: Keywords, strings with interpolation, long strings (`[[ ... ]]`), comments (`--` and `--[[ ... ]]`), numbers, definitions, function calls, builtins such as `print`, standard modules such as `math`, instance variables (`@field`, `@@class`), table keys and operators.
- ⚡ **Smart Autocompletion**: Integrated completion provider for keywords, standard library namespaces (`math.`, `string.`, `table.`, `io.`, `os.`, `coroutine.`), snippet completions (`class`, `function`, `if`, `while`, `switch`, `for in *`, `with`, `->`), string methods after `\`, the current class's members after `@`, and the names declared in scope at the cursor. Nothing is offered inside strings or comments.
- 📐 **Indentation & Block Folding**: Folding for blocks, classes, tables and block comments from the syntax tree, and indentation that follows the line before.
- 🔍 **Syntax Diagnostic Linter**: Built-in linter checking for unclosed strings, bracket/brace mismatches (`()`, `[]`, `{}`), and mixed tab/space indentation.
- 💬 **Comment Toggling**: Configured `commentTokens` for line (`--`) and block (`--[[` / `]]`) toggling via editor shortcuts.
- 🔒 **Auto-Closing Brackets**: Language data configuration for auto-closing quotes and brackets.

---

## Installation

```bash
npm install codemirror-lang-moonscript @codemirror/language @codemirror/state @codemirror/view
```

---

## Quick Usage

```javascript
import { EditorState } from '@codemirror/state';
import { EditorView, basicSetup } from 'codemirror';
import { moonscript } from 'codemirror-lang-moonscript';

const state = EditorState.create({
  doc: `class Thing extends Parent
  new: (@name) =>
    @value = 42

  greet: ->
    print "Hello " .. @name`,
  extensions: [
    basicSetup,
    moonscript({ linter: true })
  ]
});

new EditorView({
  state,
  parent: document.getElementById('editor')
});
```

---

## Configuration Options

The `moonscript(config?: MoonScriptConfig)` extension factory accepts an optional configuration object:

```typescript
interface MoonScriptConfig {
  /**
   * Enable autocompletion extension provider.
   * Registered via languageData.autocomplete.
   * @default true
   */
  autocomplete?: boolean;

  /**
   * Enable real-time syntax diagnostic linter.
   * @default false
   */
  linter?: boolean;
}
```

---

## API Exports

The package exports the following symbols:

- `moonscript(config?: MoonScriptConfig)`: Returns the primary `LanguageSupport` extension.
- `moonscriptLanguage`: The CodeMirror 6 `LRLanguage`, with its `languageData`.
- `moonscriptParser`: The Lezer parser, with highlighting and folding props.
- `moonscriptIndentService`: The indentation service included by `moonscript()`.
- `moonscriptStreamParser`: The regex tokenizer that this package used before it had a Lezer grammar. It is deprecated and kept for code that builds a `StreamLanguage` from it.
- `moonscriptCompletionSource`: Autocompletion provider function for `@codemirror/autocomplete`.
- `moonscriptFoldService`: The indentation-based fold service from the stream mode. `moonscript()` folds from the syntax tree, so it doesn't include this service.
- `moonscriptLinter`: Real-time diagnostic linter extension for `@codemirror/lint`.
- `moonscriptLintSource`: Raw diagnostic source function `(view: EditorView) => Diagnostic[]`.

---

## Development

The grammar is in `src/moonscript.grammar`, and `src/tokens.ts` holds the tokenizers for indentation, long strings and the other tokens that depend on the text around them. `npm run grammar` generates `src/parser.ts` from them. The `build`, `test` and `dev` scripts run it first. Generating the parser takes a minute or two.

`npm test` runs the grammar test cases in `test/cases/` and the tests in `test/moonscript.test.ts`.

## Interactive Playground Showcase

Launch the local dev server to try the interactive studio demo:

```bash
npm run dev
```

Then open `http://localhost:3000` in your browser.

---

## License

[MIT](LICENSE)
