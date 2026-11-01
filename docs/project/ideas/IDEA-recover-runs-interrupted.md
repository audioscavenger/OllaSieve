## OllaSurf authinking recovery

OllaSurf must auto-recover the bugs from either the model, the provider, or OpenChamber by injecting a short prompt when a hang occurs during a run.

Example:

```
All tests pass after the changes. Now I should commit these changes as part of the workflow fixes.

git add .github/workflows/triage-label.yml .github/workflows/release.yml
(no output)
<dots_function_call> <invoke name="shell"> <parameter name="command"> git commit -m "Fix gt auth login in CI workflows --no-input alone asks for a login method (--with-token, --oauth or --ssh-key). Pipe the GITEA_TOKEN secret into gt via stdin with --with-token so it authenticates non-interactively in the job container." </parameter> <parameter name="workdir"> /e/Gitea/skills </parameter> </invoke> </dots_function_call>
```

This is probably coming from openrouter/free (unreliable) or a higher level bug (xml tags mangling). 

Either way, project E:\Gitea\ollama-warden\ was handling this just fine for Goose by injecting a short "Continue where you left off".

Solution: pull recovery code from ollama-warden and import to OllaSurf in the right module.

To be grilled with docs.
