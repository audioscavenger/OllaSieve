Here are 4 prompts - one per criterion - engineered to hit each classification bucket cleanly:

## 1. trivial: qwen2.5-coder:0.5b

Prompt: 
```
Rename the variable oldName to newName in src/config.js.
```

Trivial — single symbol rename, one file, no design judgement. tev1 should pick trivial with high confidence.

## 2. research: deepseek-r1:32b

Prompt:
```
How does resolveTier() determine the provider tier? Explain the logic without modifying any code.
```

Research — asking to explain existing code behaviour without requesting any edits. Matches "find where something is implemented" / "summarise what a change does." Should map to research.

## 3. implement: qwen3.5:9b

Prompt: 
```
Add a getStatus() endpoint to the proxy server that returns { ok: true } on GET /status. Include a test.
```

Implement — well-specified function/endpoint, localized, test included. Fits "ordinary engineering with a clear, bounded shape."

## 4. hard: qwen3.8:27b

Prompt: 
```
Debug why resolveTier() mis-picks a provider under concurrent requests, and design a refactor plan with a new selection logic.
```

Hard — unknown-cause debugging, concurrency, cross-module refactor, high blast radius. Requires reasoning about state races in switchConfig + recordFailure + setState. Should map to hard.

Tip: When you test them in OC's AUTO mode, watch the OllaClass: DEBUG reply_sent line — it prints category= and confidence= per call. 
If a prompt lands in the wrong bucket, the criterion wording vs. the prompt phrasing is usually the gap to tweak.
