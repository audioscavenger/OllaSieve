## Unreleased
 
* Fixed OllaClass classifier criteria deviation (ticket #19): removed criteria override logic in `src/class-server.js` to forward OpenChamber `questions` unchanged, preserving user-defined criteria ownership. Verified all 78 tests pass.