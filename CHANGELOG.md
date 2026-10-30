## 0.2.0 (2026-10-29)

* Fixed OllaClass classifier criteria deviation (ticket #19): removed criteria override logic in `src/class-server.js`; OpenChamber `questions` forwarded unchanged; `buildCategoryCriteria()` removed; `CATEGORY_CRITERIA` + `buildJevPayload()` preserved for internal OllaSurf format. All 78 tests pass.
* Added `docs/classifier-quality-and-criteria-deviation.md` documenting deviation and fix.
* Closed Gitea #19 with Reason: completed.

## Unreleased
 
* 