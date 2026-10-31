# Wayfinder Skill Reference

## Overview

**Wayfinder** is a planning framework for breaking down large, complex work into manageable tickets. It's designed for situations where you are in the "fog of war" — you don't yet know the path to your goal and need to discover it step by step.

## Core Concept

- **Fog of War Planning**: When you have no idea where to go, Wayfinder helps you map out the journey in advance.
- **Map Structure**: Each task becomes a "ticket" with a solution, tracked in a map that shows dependencies and progress.
- **Decisions Locked in Tickets**: When a decision is made, it's recorded in the ticket and summarized on the parent map.

## Ticket Types

| Type | Purpose |
|------|----------|
| **Research** | AI goes out, finds information, brings it back. Used when you need to gather data before deciding. |
| **Prototype** | Build a quick prototype to get feedback. Prevents the work from becoming a waterfall. |
| **Interrogation** | Discuss implementation details with the team. Deep dive into specific aspects. |
| **Task** | Real-world work the agent can do (or schedule after other work). |

## Key Features

- **Tracks decisions & prototypes** in tickets, with summaries on the parent map.
- **Interlocking ticket dependencies** — some decisions can only be made after others are approved.
- **Works with any tracker** (GitHub, Linear, Jira, etc.) — just import the map and tickets.
- **Generates specs** from the map (temporary, then disappears once in code).
- **Temporary specs** — the specification is a summary document; once the code is done, the spec can be removed.

## Usage Flow

1. **Define the end goal** (e.g., "spec for Command K palette")
2. **Wayfinder surveys** the repository, asks questions, creates an initial map with ready-to-execute tickets.
3. **Work each ticket** in a new session (call Wayfinder with the ticket URL).
4. **As tickets complete**, the "fog of war" clears and new tickets unlock.
5. **When the map is done**: Wayfinder → spec → implementation tickets → code → review.

## Getting Started

- Give Wayfinder a description of what you want.
- It creates a map with tickets (research, prototype, interrogation, task types).
- Each ticket is processed in its own session (pass the ticket URL to Wayfinder).
- Monitor the map — new tickets appear as previous ones are completed.
- When the map is complete, generate a specification from it, then turn it into implementation tickets.

## Notes on Invocation

- Wayfinder itself is a **planning framework**, not an invocation syntax.
- Wayfinder doesn't require you to call it with any prefix. You set up the map once, then work tickets in whatever sessions you have.
- The skill integrates with any task tracker you already use (GitHub, Linear, Jira, etc.).

## Example Use Cases

- Adding a command palette with new actions (spec → tickets → implementation)
- Course planning
- Engineering work
- Building a garden office (survey, contacts, companies)

## Summary Tree

```
Wayfinder Skill
├── Core Concept
│   └── Fog of War Planning
│       └── Map Structure
│           ├── Ticket Types
│           │   ├── Research — AI gathers info
│           │   ├── Prototype — quick feedback
│           │   ├── Interrogation — deep discussion
│           │   └── Task — real-world work
│           └── Key Features
│               ├── Tracks decisions & prototypes
│               ├── Interlocking dependencies
│               ├── Works with any tracker
│               └── Generates specs
│
├── Usage Examples
│   ├── Command palette spec
│   ├── Course planning
│   ├── Engineering work
│   └── Garden office build
│
├── Benefits
│   ├── Handles work too large for one session
│   ├── Decisions locked in tickets
│   ├── Specs are temporary
│   └── Liberating — start without knowing the path
│
└── Getting Started
    ├── Define end goal
    ├── Wayfinder surveys & creates map
    ├── Work tickets in sessions
    ├── Fog clears as tickets complete
    └── Map → spec → tickets → implement → review
```
