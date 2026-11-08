# OpenChamber wording and usage sources

Clone inspected read-only at `E:/Github/openchamber` (repo already present there).

## Turn wording above the prompt box

Not provider or model output. OpenChamber ships a local copy list:

- `packages/ui/src/lib/easter-eggs/copy/en.ts` - `thinking` array includes
  "mulling it over", "chewing on it", "staring at the ceiling",
  "scratching its head", "consulting the rubber duck",
  "weighing every token", "plotting something", "talking to itself",
  "brewing an idea", "taking a deep breath", "reading between the lines",
  "overthinking it, probably", "boiling the ocean".

The user-visible phrases pivot between this internal list. Implication for
OllaSieve: offer the same list as a keyword/category set (AUDIO optional silly
sounds can key off the same categories), not as a provider field. The backend
should expose a coarse category (thinking/tool/research/result) and let the
page pick the phrasing.

## Dollar/request usage (since ~2.5.3)

Usage UI lives at `packages/ui/src/components/sections/usage/`:

- `UsagePage.tsx`, `UsageSidebar.tsx`, `UsageCard.tsx` render quota from
  `useQuotaStore(...).fetchProviderQuota / fetchAllQuotas`.
- `QuotaCredentials.tsx` shows per-provider credentials for
  `exe-dev`, `cursor`, `zenmux` against runtime routes like
  `/api/quota/credentials/{providerId}`.
- Providers are wired through the `@opencode/client` integration catalog
  (e.g. `opencode-claude` plugin for Claude Code, OpenCode Go signed-in
  meters and Console budgets shown in `ConsoleBudgetsSection.tsx`).

So the figures come from provider quota/usage APIs via the OpenCode
integration layer, not from captured response headers. Headers may still carry
signals (see headers-toggle ticket), but the official source is the quota API
per provider.

## Reactive retry vs OllaSurf proactive switching

OpenChamber retries the same provider a few times before falling back: purely
reactive. It does not warn before a limit and does not guess alternatives.
OllaSurf stays proactive: sequential exhaustion, account cascade and
cross-pool fallback before a cap is hit, without waiting for failures.

## Sources

- `packages/ui/src/lib/easter-eggs/copy/en.ts`
- `packages/ui/src/components/sections/usage/*`
- `packages/ui/src/lib/i18n/messages/en.settings.ts` (usage strings)
