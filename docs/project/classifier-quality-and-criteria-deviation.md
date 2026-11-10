# OllaClass Classifier Quality & Criteria Deviation

## Classification Quality Depends on Model

Testing confirmed: the tev1 model size directly impacts routing accuracy.

| Model     | `trivial`                      | `research`              | `implement` | `hard` |
| --------- | ------------------------------ | ----------------------- | ----------- | ------ |
| tev1:0.8b | 0.48 / 0.52 split vs implement | 0.07 (misrouted)        | 0.75-0.81   | N/A    |
| tev1:4b   | Not tested cleanly             | 0.92 with proper prompt | 0.75        | 0.97   |

**Key finding:** The prompt wording matters more than model size for `research` vs `implement` distinction. The model size helps with confidence calibration, but the **criteria text** and **prompt framing** are what drive the choice.

### Practical Guidance

| Desired Tier | Prompt Pattern That Works                                             |
| ------------ | --------------------------------------------------------------------- |
| trivial      | "Rename X to Y in file Z"                                             |
| research     | "Explain how X works **without modifying any code**"                  |
| implement    | "Implement function X", "Add endpoint Y", "Fix bug in Z"              |
| hard         | "Debug why X fails under concurrency", "Design cross-module refactor" |

---

## OllaClass Configuration in OpenChamber

In OpenChamber Settings > Routing > Classifier:

- **Endpoint:** `http://127.0.0.1:11401/v1/systemone`
- **Model:** Any model name - OpenChamber sends this as `model: "auto"` (or your custom name)
- **OllaClass normalizes:** `"auto"` / `"ollasurf/auto"` → `config.class.tev1Model` (default `"tev1:4b"`) before forwarding to tev1

The model you enter in OC's classifier settings is passed through OllaClass to tev1. OllaClass does not validate it - it proxies the model string to tev1's endpoint. Ensure tev1 has the model available (pulled in Ollama on port 11433).

---

## Deviation: OllaClass Rewrites Category Prompts (Criteria)

> **Note on line numbers:** References to `lines ~134-152` and `lines ~293-306` describe the pre-fix working-tree state of `src/class-server.js` at the time of writing. The deviation was introduced during this session as uncommitted changes; it was never present in the committed `HEAD` baseline.

### What Happened

During the session fixing the `trivial` vs `implement` classification (tev1:0.8b couldn't distinguish "rename variable"), the fix added logic in `src/class-server.js` that **overrides OpenChamber's criteria with OllaClass's internal `CATEGORY_CRITERIA`**:

```javascript
// In the handler for POST /v1/systemone (lines ~134-152)
if (body.state && body.questions) {
  const questionsCopy = { ...body.questions };
  for (const key of Object.keys(questionsCopy)) {
    const q = questionsCopy[key];
    if (q && q.type === "choice" && q.criteria) {
      // DEVIATION: Replaces OC's criteria with OllaClass's own
      questionsCopy[key].criteria = buildCategoryCriteria(config);
    }
  }
  payload = {
    model,
    state: {
      prompt,
      action,
    },
    questions: questionsCopy,
  };
}
```

### Why This Is a Deviation

1. **OpenChamber owns the criteria** - the user configures classification criteria in OC's settings. OllaClass is a transparent proxy to tev1.
2. **No spec authorized this** - the original spec (ticket #06, spec-launcher-and-classifier.md) says OllaClass "forwards tev1-compatible structure" and "builds Jev-style payload" - it does not authorize rewriting OC's criteria.
3. **Surprises the operator** - the criteria the user crafted in OC are silently discarded and replaced with OllaClass's hardcoded descriptions.
4. **Breaks customization** - if a user wants different criteria (e.g., domain-specific categories, different threshold wording), OllaClass ignores them.

### When It Was Introduced

This deviation was introduced in **this session** (uncommitted changes to `src/class-server.js`). The original codebase did not have this override - it either:

- Built its own payload from `{ prompt, action }` for internal OllaSurf format, OR
- Forwarded OC's `questions` verbatim (the intended design)

The override was a well-intentioned but unauthorized fix for tev1:0.8b's poor discrimination.

---

## Spec: Fix Criteria Override Deviation

### Requirement

**OllaClass must forward OpenChamber's `questions` unchanged.** Only normalize:

- `model`: `"auto"` / `"ollasurf/auto"` → `config.class.tev1Model`
- `prompt`: extract from `body.prompt` or `body.state.request`
- `action`: extract from `body.action` or `body.state.action`

The `questions` object (including all `criteria`, `instructions`, `type`) must pass through verbatim.

### Changes Required

**File:** `src/class-server.js`

**Remove** the criteria override logic in the OpenChamber format handler (lines ~134-152):

```javascript
// BEFORE (deviation)
if (body.state && body.questions) {
  const questionsCopy = { ...body.questions };
  for (const key of Object.keys(questionsCopy)) {
    const q = questionsCopy[key];
    if (q && q.type === "choice" && q.criteria) {
      questionsCopy[key].criteria = buildCategoryCriteria(config); // REMOVE
    }
  }
  payload = {
    model,
    state: {
      prompt,
      action,
    },
    questions: questionsCopy,
  };
}

// AFTER (fix)
if (body.state && body.questions) {
  // Forward OpenChamber's questions unchanged - they own the criteria
  payload = {
    model,
    state: {
      prompt,
      action,
    },
    questions: body.questions, // pass through verbatim
  };
}
```

**Delete** `buildCategoryCriteria()` function (lines ~293-306) - no longer needed.

**Keep** `CATEGORY_CRITERIA` and `buildJevPayload()` for internal OllaSurf format (when `ollasurf/auto` routes directly without OC).

### Acceptance Criteria

1. OpenChamber's classifier test with custom criteria works - OC's criteria are sent to tev1 unchanged
2. Internal `ollasurf/auto` routing still uses `buildJevPayload()` with `CATEGORY_CRITERIA` (unchanged)
3. All 78 existing tests pass
4. No regression in tev1 response parsing or reply normalization

### Migration Note

If users want the tightened criteria descriptions, they should update them in **OpenChamber's classifier settings**, not in OllaClass config. This restores the correct ownership boundary: OC = classification policy, OllaClass = transport + normalization.
