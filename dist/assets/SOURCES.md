# Interface assets

Matter Review serves these files from its own origin, including during an offline local demonstration.

| Local file | Source | License |
| --- | --- | --- |
| `bootstrap-components.css` | Rules excerpted from `dist/css/bootstrap.css` in [Bootstrap 5.3.9](https://registry.npmjs.org/bootstrap/-/bootstrap-5.3.9.tgz), with local theme overrides. | [MIT](licenses/bootstrap.txt) |
| `icons.svg` | 35 unmodified symbols from `bootstrap-icons.svg` in [Bootstrap Icons 1.13.2](https://registry.npmjs.org/bootstrap-icons/-/bootstrap-icons-1.13.2.tgz). Symbol IDs match the names in the [icon gallery](https://icons.getbootstrap.com/). | [MIT](licenses/bootstrap-icons.txt) |
| `public-sans-latin.woff2` | Unmodified `files/public-sans-latin-wght-normal.woff2` from [Fontsource Variable Public Sans 5.3.0](https://registry.npmjs.org/@fontsource-variable/public-sans/-/public-sans-5.3.0.tgz). The package identifies the font revision as v21. [Public Sans project](https://github.com/uswds/public-sans) | [SIL Open Font License 1.1](licenses/public-sans.txt) |
| `fraunces-latin.woff2`, `fraunces-italic-latin.woff2` | Unmodified `files/fraunces-latin-full-normal.woff2` and `files/fraunces-latin-full-italic.woff2` from [Fontsource Variable Fraunces 5.3.1](https://registry.npmjs.org/@fontsource-variable/fraunces/-/fraunces-5.3.1.tgz). Copyright 2020 [The Fraunces Project Authors](https://github.com/undercasetype/Fraunces). | [SIL Open Font License 1.1](licenses/fraunces.txt) |

## Bootstrap components

The stylesheet includes [breadcrumb](https://getbootstrap.com/docs/5.3/components/breadcrumb/) and [badge](https://getbootstrap.com/docs/5.3/components/badge/) rules. The `bootstrap` cascade layer contains the following additional excerpts from the pinned stylesheet.

| Component | Included selectors | Source lines |
| --- | --- | --- |
| [Select](https://getbootstrap.com/docs/5.3/forms/select/) | `.form-select` and its states | 2308–2349 |
| [Buttons](https://getbootstrap.com/docs/5.3/components/buttons/) | `.btn` and its states | 2953–3032 |
| [Button groups](https://getbootstrap.com/docs/5.3/components/button-group/) | `.btn-group`, `.btn-group-vertical` | 3696–3720, 3731–3749, 3772–3795 |
| [List groups](https://getbootstrap.com/docs/5.3/components/list-group/) | `.list-group`, `.list-group-item`, `.list-group-item-action`, `.list-group-flush` | 4993–5016, 5027–5077, 5222–5230 |

The final rules in the layer set the workspace colors, border defaults and focus style. The app's own styles take precedence over this layer. The excerpts retain Bootstrap's reduced-motion rules and omit its global reset and JavaScript bundle.
