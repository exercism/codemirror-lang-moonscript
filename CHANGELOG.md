# Changelog

## Unreleased

### Breaking changes

- The package no longer exports `moonscriptStreamParser` or `moonscriptFoldService`. Code that built a `StreamLanguage` from the stream parser should use `moonscript()` or `moonscriptLanguage`, which parse a full syntax tree and fold from it.

### Changes

- `moonscriptLanguage` is now a Lezer grammar in place of the regex stream mode. It reads MoonScript's indentation-based blocks and parses all of the published Exercism solutions without errors.
- Completion reads names, scopes and class members from the syntax tree.
- Folding comes from the syntax tree, and a new indentation service lines up `else`, `elseif` and `when` with the line that opened them.
- The package exports `moonscriptParser` and `moonscriptIndentService`.
