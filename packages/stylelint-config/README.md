# `@deephaven/stylelint-config`

The stylelint configuration settings used by Deephaven Data Labs, for plain CSS
(including native nesting and CSS modules).

## Usage

Install dependencies:

```
npm install --save-dev stylelint @deephaven/stylelint-config
```

Also install all peer dependencies.

In your package.json, add a `stylelint` configuration:

```
"stylelint": { "extends": "@deephaven/stylelint-config" }
```

## `deephaven/no-unknown-custom-properties`

Reports a `var()` whose custom property is unknown, even with a fallback. A property is known if the project's stylesheets declare or register (`@property`) it, its scripts set it (`'--name':` or `setProperty('--name', …)`), or the installed `@deephaven` or React Spectrum stylesheets declare or read it. Run stylelint from the project root, on all stylesheets rather than only changed ones, since removing a definition makes the files that use it fail. `importFrom` adds stylesheets (globs), and `ignore` takes regular expressions:

```
"deephaven/no-unknown-custom-properties": [true, { "ignore": ["^--my-"] }]
```

# Legal Notices

Deephaven Data Labs and any contributors grant you a license to the content of this repository under the Apache 2.0 License, see the [LICENSE](../../LICENSE) file.
