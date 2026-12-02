# Third-party Three.js dependency

`three.module.min.js` and `Reflector.js` originate from the official Three.js r165 release (`134ff886792734a75c0a9b30aa816d19270f8526`), under the MIT license in this directory. `Reflector.js` has two localized adaptations: import the vendored browser module rather than a bare npm package name, and use a standard 8-bit reflection buffer for broader GPU compatibility.

Upstream: https://github.com/mrdoob/three.js/tree/r165
