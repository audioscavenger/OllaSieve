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

## Known gotcha: the Projects API uses the DB `id`, not the `#number`

The add-card endpoint takes the issue's **database primary key** in the URL, not the human `#number`:

```
POST /repos/{owner}/{repo}/projects/{project_id}/columns/{column_id}/issues/{ISSUE_DB_ID}
```

If you pass the `#number` (for example `.../issues/32`), Gitea responds with `{"message":"issue does not exist [id: 32, ...]"}` and does nothing. Each call fails on its own, the loop "completes" without error, and the board is left at `num_issues: 0` while the agent believes it succeeded. That is the exact failure mode behind "the tickets are supposedly on the board but I do not see them".

Read the real DB id from the issue (the `id` field, not the `number` field) before wiring:

```
tea api /repos/{owner}/{repo}/issues/{number}   # then read the "id" field
```

In `docs/wayfinder-conventions.md` section 5, the `{issue_id}` placeholder is this DB id.

Always finish with step 5 (Validate): re-read the project and confirm `num_issues` moved. If it is still 0, the wiring never happened.

---

## Reference

See `docs/wayfinder-conventions.md` (section 2, Projects board setup) for the column IDs and endpoint conventions used in this workflow.
