# Wayfinder CLI Workflow: Break into small steps

When a session stalls on a Gitea Projects endpoint issue or any multi-step CLI task, split the work into 6 discrete, verifiable steps. Each step produces an observable result (command output, file change, or API response) before the next step starts.

This prevents the agent from attempting a multi-step sequence in one call, which hides failures and makes rollback impossible.

---

## The 6 steps

1. **Confirm state** — Read current board / column IDs / issue list. Record the output.
2. **Identify endpoint / command issue** — Run the suspected command with the simplest payload. Note the exact response (success, error message, or empty result).
3. **Fix endpoint / format** — Adjust the URL, payload, or parameters based on step 2's output.
4. **Wire / execute** — Apply the fix to each item (e.g., add each child issue to the correct column).
5. **Validate** — Re-run the read command from step 1. Confirm the change appears.
6. **Document** — Update the mirror file (`docs/wayfinder-map.md`) and conventions (`docs/wayfinder-conventions.md`) to reflect the new state.

---

## Reference

See `docs/wayfinder-conventions.md` (section 2, Projects board setup) for the column IDs and endpoint conventions used in this workflow.
