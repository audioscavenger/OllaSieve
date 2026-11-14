# OpenCode Multi-Account/Credential Research

## Summary

OpenCode supports multiple accounts/credentials per provider integration through a structured credential system with an explicit "active" selection mechanism. Each provider integration can have multiple credential entries, but exactly one is designated as "active" for use.

## Data Model

### Database Schema (opencode.db)
The credential table structure:
- `id`: Unique credential identifier
- `integration_id`: Provider integration identifier (e.g., "google", "openai")
- `label`: User-defined display name for the credential (e.g., "audioscavenger", "laurentderewonko")
- `value`: Serialized credential data (OAuth tokens, API keys)
- `connector_id`: [Unused in current data] May be for UI connector labeling
- `method_id`: OAuth method identifier (e.g., "chatgpt-token-sharing")
- `active`: Boolean flag (0/1) - exactly one credential per integration_id is active
- `time_created`, `time_updated`: Timestamps

### Key Findings from Sample Data
- Integration "google" has two credentials:
  - "audioscavenger" (active=1)
  - "laurentderewonko" (active=0)
- Integration "opencode" has two credentials:
  - "21H2-LTSC" (active=1) 
  - "OpenCode Console" (active=0)
- All sample `connector_id` values are `null` (field appears unused)
- The "active" flag reliably distinguishes the selected credential

## Selection Logic

### Core Enforcement (OpenCode Core)
OpenCode's credential creation ensures exactly one active credential per integration:
- When creating a credential with `activate: true`, any existing active credential for that integration is automatically deactivated
- This is implemented in `packages/core/src/credential.ts` in the `create` method

### Runtime Lookup (OpenCode Auth)
OpenCode's auth layer provides multiple interfaces:

1. **Active credential extraction**: `projectCredentialEntries` function (packages/web/server/lib/opencode/auth.js:119-126)
   - Iterates through all credentials
   - Returns a map of integration_id → credential value for entries where `active === true`

2. **Selected login for OAuth**: `selectedLogin` function (packages/web/server/lib/opencode/auth.js:171)
   - Returns the active OAuth credential for a specific integration_id
   - Used for OAuth token refresh scenarios

3. **Provider auth getter**: `getProviderAuth` (packages/web/server/lib/opencode/auth.js:196-198)
   - Returns the stored credential for a provider_id (which matches integration_id for most providers)

### Credential Selection Process
1. UI components display all credentials for an integration
2. User can switch active credential via "Use" button (ProviderAccounts.tsx:195-206)
3. OpenCode's auth layer reads the active credential using the above mechanisms
4. Quota providers, voice keys, and routing use the credential selected by OpenCode

## UI Display

### Provider Accounts Component (packages/ui/src/components/sections/providers/ProviderAccounts.tsx)

#### Account Listing
- Displays all connections (stored credentials + environment variables)
- Stored credentials show:
  - User-defined `label` as the account name
  - Method icon (key/OAuth/external)
  - Active badge when `active === true`

#### Active Account Indicator
- Green badge labeled "Active" on the active credential (ProviderAccounts.tsx:186-190)
- Shows status: "Connected", "Accounts (2)", "Sign-in needed", etc. (ProviderAuth.ts:getProviderCardStatus)

#### Account Switching
- "Use" button appears for non-active credentials (ProviderAccounts.tsx:195-206)
- Can switch which credential is active
- Right-click menu offers "Rename" and "Remove" options

#### Multi-Account Status
- Provider card shows "Accounts (2)" status when multiple credentials exist (ProviderAuth.ts:getProviderCardStatus)
- Account switching is enabled when there are multiple credentials (ProviderAuth.ts:getAccountSwitching)

### Account Types
1. **Stored credentials** (type: 'credential'): Shown as accounts with rename/remove actions
2. **Environment variables** (type: 'env'): Shown as read-only terminal connections
3. **External credentials** (type: 'external'): Shown for CLI logins
4. **OAuth credentials**: Treated as accounts that can be switched

## Account Lifecycle

### Creation
- User adds new credential (e.g., "laurentderewonko")
- UI shows "Add account" or similar action
- OpenCode creates credential with `activate: true` (deactivates previous active)

### Switching
- User clicks "Use" button on non-active account
- UI calls `onActivate` callback
- Updates `active` flag in OpenCode

### Renaming
- User right-clicks account → "Rename"
- UI shows inline rename field
- Calls `onRename` callback
- Updates `label` in database

### Removal
- User right-clicks account → "Remove"
- UI calls `onRemove` callback
- If removed account was active, the next available credential becomes active
- If no other credentials remain, integration has no active credential

## Integration with OpenChamber

### Credential Source
- OpenChamber uses OpenCode's credential API to read credentials
- It respects the `active` flag to determine which credential to use
- OpenChamber reads credentials from the running OpenCode instance, not from auth.json

### Quota and Voice
- Quota providers (hyper, deepseek, opencode-go, etc.) use OpenCode credentials
- Voice keys use OpenCode credentials
- Routing uses OpenCode credentials
- All these layers rely on OpenCode's selected active credential

## Connector_id Field

The credential table has a `connector_id` column but it's unused in the sample data:
- All sample rows have `connector_id: null`
- May be a future feature for UI connector labeling
- Currently not part OpenCode/OpenChamber credential selection logic

## Key Differences vs. Legacy OpenCode

### OpenCode v2 vs. v1
- **Before**: Credentials stored in `~/.local/share/opencode/auth.json`
- **After**: Credentials stored in OpenCode's SQLite database
- **Benefit**: Better lifecycle management, supports multiple accounts per integration

### Multi-Account Support
- **Before**: auth.json key entries keyed by provider name, only one credential per provider
- **Now**: SQLite credential table supports multiple credentials per integration_id
- **Benefit**: Users can have multiple accounts for the same provider (e.g., multiple Google accounts)

## Limitations

1. **Connector_id unused**: The `connector_id` field exists but is not utilized
2. **UI-specific**: Some logic is OpenChamber-specific; external OpenCode instances would need client changes for full multi-account support
3. **Migration**: OpenCode v2 imports from auth.json during migration, preserving single-account behavior initially

## Conclusion

OpenCode/OpenChamber provides robust multi-account support per provider integration:
- Unlimited credentials per integration
- Exactly one active credential enforced by core
- Clear UI indicators and switching capability
- Backward compatible with legacy single-account setups
- Future-ready with connector_id field for enhanced UI features