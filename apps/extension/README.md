# Job Firewall Chrome Extension

WXT + TypeScript MV3 scaffold for the Job Firewall browser extension.

## What it does now

- Shows a popup branded **Job Firewall**.
- Includes the click-to-scan button copy: **Call Bullshit**.
- Uses only `activeTab` + `scripting` permissions and no broad host permissions.
- On user click, executes extraction in the active tab only.
- Builds and validates a `page_scan.v1` object with `parsePageScan` from `@job-firewall/schemas`.
- Produces a local mock `ai_verdict.v1` result, validates it with `parseAiVerdict`, and grounds evidence quotes in the current page.
- Displays score, verdict, recommendation, flags, evidence quotes, recruiter questions, and detected page fields.
- Shows the placeholder: “Google sign-in coming next; no API keys needed.”

No backend calls, API keys, secrets, hidden scraping, or provider integrations are implemented.

## Local setup

From the project root:

```powershell
cd C:\AI_STATION\projects\job-firewall
npm install -w @job-firewall/extension
```

## Develop

```powershell
npm run dev -w @job-firewall/extension
```

WXT will start the extension development workflow and maintain generated files under `apps/extension/.wxt/`.

## Typecheck

```powershell
npm run typecheck -w @job-firewall/extension
```

## Build

```powershell
npm run build -w @job-firewall/extension
```

A successful Chrome build can be loaded unpacked from:

```text
C:\AI_STATION\projects\job-firewall\apps\extension\.output\chrome-mv3
```

## Load unpacked in Chrome

1. Run the build command above.
2. Open `chrome://extensions`.
3. Enable **Developer mode**.
4. Click **Load unpacked**.
5. Select `C:\AI_STATION\projects\job-firewall\apps\extension\.output\chrome-mv3`.
6. Open a job page, click the extension icon, then click **Call Bullshit**.

## Permission model

The extension requests:

- `activeTab`: temporary access to the active page after a user gesture.
- `scripting`: executes the extraction function in the active tab after the button click.

It intentionally does not request broad host permissions and does not perform background crawling.
