# Job Firewall Agent Instructions

These rules apply to `C:\AI_STATION\projects\job-firewall` and descendants.

- Use Direct Mode: read files, inspect git state, and verify locally before claiming completion.
- Stay scoped to this project unless the user explicitly assigns broader ownership.
- Do not modify unrelated directories or revert other workers' changes.
- Do not add secrets, real API keys, tokens, credentials, private browser data, or production environment values.
- API keys are backend-only. The extension must never call AI providers directly or ask users for provider keys.
- Preserve the activeTab / click-to-read principle: the extension should read the current page only after a user action and only for the active tab context needed for the scan.
- Default scan is a low-cost page scan using cached results and quotas. Deep check is opt-in and may use external search providers later.
- Keep provider choice adapter-configurable. Do not hardcode a single AI provider into user-facing behavior or docs except as an environment-configured recommendation.
- Future app workers should keep contracts documented before implementing schema code and should update `docs/implementation-ledger.md` with meaningful decisions.
