# OllaSieve

A local Node.js manager that fronts model providers for OpenCode and OpenChamber: it routes chat requests through a free-pool, wraps prompts through a classifier, and watches usage against each provider's free tier.

Status: in rebuild. See `docs/project/gateway-page.md` (the plan) and `docs/adr/0001-gateway-rebuild.md` (the decision that triggered it). The only working surface today is the OllaClass classifier; the OllaSurf proxy and the Gateway manager are being written against the plan.

## Roles

- OllaClass :11401 - the classifier. Wraps tev1 into an OpenChamber-compatible `/v1/systemone` endpoint. Working today.
- OllaSurf :11400 - the model-provider proxy. Rebuilt against the plan (four ranked task pools, per-model caps).
- Gateway :9091 - the manager. Serves the page and its JSON API. Rebuilt against the plan.

## Getting Started

### Prerequisites
- Node.js >= 20
- Ollama (optional, for the local tev1 classifier model)

### Installation
```bash
git clone <repo-url>
cd ollasieve
npm install
```

`better-sqlite3` builds a small native module during install (`prebuild-install`). npm 11 gates every third-party install script behind an approval list, so the approval is committed in this repo (the `allowScripts` field in `package.json`) and a plain `npm install` already builds the module.

If npm reports that `better-sqlite3`'s install script was skipped (approval missing, or the version changed so it no longer matches), re-approve and let it build:
```bash
npm install-scripts approve better-sqlite3
npm install
```

> This runs **after** `npm install`, not before - it operates on the installed package and writes the approval into `package.json`.

### Configuration

Create `ollasieve.config.json` in project root:
```json
{
  "version": 1,
  "server": {
    "host": "127.0.0.1",
    "surfPort": 11400,
    "classPort": 11401,
    "gatewayPort": 9091
  },
  "storage": {
    "dbPath": "./data/ollasieve.db"
  },
  "class": {
    "enabled": true,
    "tev1Endpoint": "http://127.0.0.1:11433/v1/systemone",
    "tev1Model": "tev1:0.8b"
  }
}
```

### Running
```bash
# Start the service (OllaClass today; OllaSurf and Gateway land as they are rebuilt)
npm start

# Deep debug tracing: trace requests and the wrapped OllaClass replies
npm start -- --debug

# Equivalent shortcut
npm run debug

# Show help
npm start -- --help

# Run unit tests
npm test
```

## Classifier (working)

`POST /v1/systemone` on :11401 classifies a prompt via tev1 and returns a category with confidence. It accepts both the OpenChamber shape (`{ state, questions }`) and the internal shape (`{ prompt, action }`), and applies confidence gating against `class.confidenceThreshold`. See `docs/project/classifier-quality-and-criteria-deviation.md` for the prompt and criteria guidance.

## The rebuild

The rest of the plan lives in `docs/project/gateway-page.md`. The key decisions, recorded in `docs/adr/0001-gateway-rebuild.md`:

- Backend moves to `backend/`, frontend (React + Vite + Tailwind + shadcn/ui) to `frontend/`.
- OllaSurf becomes a proxy over four ranked task pools (`hard`, `trivial`, `research`, `implement`) with per-model, per-dimension caps.
- Usage comes from three sources reconciled into one number per bar: the local ledger, provider probes, and OpenCode stats.
- Provider config is pulled read-only from OpenCode, OpenChamber and the environment.
- One SQLite database per entity, no foreign keys.

## License
MIT - see LICENSE.