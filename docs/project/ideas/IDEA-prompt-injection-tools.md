## OllaSurf should offer an option to auto-inject short reminder prompts

### What happened

The agent kept hitting this issue:

* Thinking: We need to commit this fix. Let's commit the change.

```
Invalid arguments for tool "execute": - code: Missing key Arguments provided: { "command": "git add .github/workflows/release.yml && git commit -m \"Fix: use TAG as title for gt release create (remove refs/tags/ prefix)\n\nThe release title should be the tag name without 'refs/tags/' prefix.\n\"", "workdir": "/e/Gitea/skills" } Update the arguments and call the tool again.
```

Agent recovers: I need to use shell tool instead.

* Thinking: The edit looks correct now. The tag v1.5.23 (or whatever GITHUB_REF_NAME is, e.g., v1.5.23) is passed as the positional argument to gt release create. The title is also set to the full tag name with v. Let me commit and push.

```
Invalid arguments for tool "execute": - code: Missing key Arguments provided: { "command": "git commit -am \"Fix: pass tag to gt release create as positional arg\"", "workdir": "/e/Gitea/skills" } Update the arguments and call the tool again.
```

Agent recovers and admit its own problem: I keep hitting this issue - the execute tool requires a code key, not a command key. I need to use the shell tool instead.

### Error cause

Reason: The `execute` tool expects a single parameter named **`code`**, not `command`. Yet the agent passed this:

```json
{ "command": "git commit -am \"Fix: ...\"", "workdir": "/e/Gitea/skills" }
```

### Potential root causes

Was this hallucination or embedded training quirk?
  Not hallucination - the tool definition is explicit: code: string.

Embedded pattern confusion?
  Many agents (including previous versions of yourself and that agent) initially type command because that’s the name used by shell.

### Extra context: user session history and report

Agent was openrouter/free (yet again). My prompt (during a long back and forth debug session for a github workflow actions) was a reply after a tag pushed to trigger an action, and I saw the action failing in gitea, so I replied this:

```
oh no: failed again, at this step of the action:

  Create Gitea release
  Run # Extract this version's changelog entries for release notes.
  # Extract this version's changelog entries for release notes.
  TAG="${GITHUB_REF_NAME#v}"
  NOTES=$(awk -v ver="${TAG}" '$0 ~ "^- " ver " " {flag=1; print; next} flag && /^## / {exit} flag {print}' CHANGELOG.md)
  gt release create --no-input --repo audioscavenger/skills --title "${GITHUB_REF_NAME}" --notes "${NOTES}"
  shell: bash -e {0}
  Error: missing required input: Tag (pass it as an argument)
  Error: Process completed with exit code 2.

```

* runs where the agent error happened: openchamber://session/ses_e686b4837ffeS1VaOm1zQgk5e4?message=msg_1988badb900122deiZZ2x1WAsr
* /correct skill report: openchamber://session/ses_e686b4837ffeS1VaOm1zQgk5e4?message=msg_19890da69001HYIjlBwHXfOLbU


### Potential solution

The /correct skill proposed that the fix is simply to have the agent remember the different parameter names for each tool.

My take: I read this "fix" proposal as an auto-append of a short prompt, as reminder for the agent, when it's about to execute the `execute` tool.

Problem with this approach: how does OllaSurf know when to apply it? By grep keywords from my prompt to guess that the agent will surely call the execute or shell tool? In the example above, I never mentioned to "fix the bug, execute some tests, and run commit and push", which is exectly what I wanted and exactly what the agent did.

Bottom line, without my prompts being perfect each time (which defeats the purpose of trusting an agent to remember what we are doing), OllaSurf cannot easily guess which tool will be used or if a tool at all will be used, and auto-appending prompt reminders when not needed costs tokens.

Calling tev1 in parallel to guess if a prompt I send will trigger a tool call would be an idea, but running tev1 locally on CPU costs 10 to 20s. If tev1 was on GPU that would make sense with 300ms only. But on GPU the 4b version costs 3.2GB VRAM versu the 0.8b that costs 1.2GB VRAM. 

To be grilled with docs.

### Further considerations 1

Tev1 on GPU will totally prevent me from even loading qwen3-coder:30b, qwen3.8:27b, or deepseek-r1, which are all really useful models. Those models MUST be 100% on GPU.

Another choice would be to only allow smaller trivial coder models on local GPU, in which case I can load 1 trivial coder model + tev1 all 100% on gepu, and have room for OLLAMA_NUM_PARALLEL=2 or 3, which means it's like multiple sub-agents locally. 

OLLAMA_NUM_PARALLEL sets the maximum number of simultaneous requests each loaded model can process at the same time; default is 1. Required VRAM will scale by OLLAMA_NUM_PARALLEL * OLLAMA_CONTEXT_LENGTH.

I must test what's the real cost of the context for models like these:

NAME                       ID              SIZE      context length
-------------------------- --------------- --------- --------------
qwen2.5-coder:14b          9ec8897f747e    9.0 GB    32768
qwen3.5:9b                 56671c2ab938    6.6 GB    262144

It's possible that 32768 context costs only 1 or 2GB, but 262144 will definitely cost 4 to 6GB.
But then, running 2 requests on the same GPU will divide the speed by 2, flat and simple. We can simulate sub-agents but is the extra time for each request worth it?

These are tev1 considerations that should move to the OllaClass project map.

To be grilled with docs.

### Further considerations 2

Maybe I could test OLLAMA_MAX_LOADED_MODELS=2 and load qwen3.8:27b, then tev1, and see if only tev1 offloads to CPU, and by how much (both for 0.8b and 4b versions). Then test the usual prompt with tev1 and see how much time increases from 300ms?

These are tev1 considerations that should move to the OllaClass project map.

To be grilled with docs.
