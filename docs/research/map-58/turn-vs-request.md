# Turn vs Request Counting in AI Agents

## Definitions

Based on authoritative sources in the OpenClaw model-call metrics documentation:

- **request** - one observable model/provider request. Native embedded model calls use this unit, and exporters treat a missing value as `request` for compatibility with older or external emitters.

- **turn** - one opaque agent CLI turn that may contain hidden model requests, retries, tool work, or background work. Claude Code CLI and Codex app-server calls use this unit.

Both units remain model-call spans so trace backends can render model input, output, usage, and hierarchy. Request spans use the API-derived GenAI operation (`chat`, `generate_content`, or `text_completion`), while turn spans use `gen_ai.operation.name = invoke_agent`. Both contribute to `gen_ai.client.operation.duration`, where the operation name keeps direct request latency separate from full-turn latency.

## How Turns and Requests Are Counted

### OpenRouter API (OpenAI, Anthropic, etc.)

- **Request Counting**: Each API call to a model (including streaming) counts as one request. The OpenRouter API enforces rate limits based on requests per minute (RPM) and requests per day (RPD), not token counts.
- **Turn Counting**: In agent systems, a "turn" is defined as one user message plus the agent's response. OpenClaw's `SessionTurn` component defines a turn as "the user's input plus all subsequent assistant responses" (Kortix SDK). OpenChamber defines a turn as "one opaque agent CLI turn that may contain hidden model requests, retries, tool work, or background work" (OpenClaw model-call metrics).

### OpenCode Console

OpenCode counts turns as "logical grouping of user input plus the subsequent assistant and tool responses" (Suna glossary). Each turn starts with a user message followed by 0+ assistant messages, with grouping logic implemented in `groupMessagesIntoTurns` (Kortix SDK).

### OpenChamber

OpenChamber defines a turn as "one opaque agent CLI turn that may contain hidden model requests, retries, tool work, or background work" (OpenClaw model-call metrics). This means a single user message followed by an assistant response may involve multiple internal model calls, retries, or tool executions.

### OpenAI API

OpenAI's API does not explicitly define "turns" in public documentation, but in practice:

- One API request = one request
- A "conversation turn" = one user message + one assistant response
- Multiple requests can be made within a single conversational turn for multi-step reasoning

### OpenClaw (Claude Code, Suna)

- **Request** spans represent individual model/provider requests visible in the trace
- **Turn** spans represent the CLI boundary around one agent turn, which may include multiple model requests, retries, or tool calls
- The `openclaw.model_call.observation_unit` attribute distinguishes these: `request` for individual model calls, `turn` for CLI agent turns

## Key Differences

| Aspect         | Request                                   | Turn                                                            |
| -------------- | ----------------------------------------- | --------------------------------------------------------------- |
| **Scope**      | Single model/provider HTTP call           | One agent CLI turn boundary                                     |
| **Visibility** | Directly observable in HTTP traces        | Opaque to HTTP traces; may contain hidden requests              |
| **Counting**   | Per HTTP request (RPM/RPD limits)         | Per agent turn (CLI boundary)                                   |
| **Content**    | Single request payload and response       | May include multiple hidden requests, tool calls, retries       |
| **Use Case**   | API rate limits, billing, provider quotas | Agent workflow management, tool execution, multi-step reasoning |

## Sources

1. OpenClaw Model-Call Metrics Documentation: "request" and "turn" definitions
2. OpenClaw CLI model-call fidelity section: "Claude Code CLI turns emit one synthetic, turn-level `openclaw.model.call` span"
3. Kortix SDK SessionTurn component: "SessionTurn manages a single user message and all subsequent assistant responses"
4. Suna Glossary: "A logical grouping of user input plus the subsequent assistant and tool responses"
5. OpenChamber Documentation: "OpenChamber checks the result after every turn and keeps the agent working until it completes the goal"
6. OpenCode Session-Turn Documentation: "SessionTurn manages a single user message and all subsequent assistant responses"

## Conclusion

The canonical definition across the platforms is:

- **Turn** = User message + all subsequent assistant responses (including tool calls, reasoning, etc.)
- **Request** = One observable model/provider HTTP call

This distinction is critical for understanding rate limits, billing, and agent workflow management. Turns are the unit of agent workflow; requests are the unit of provider API usage.
