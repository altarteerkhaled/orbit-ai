# Installation on Linux

Get approval for the extension and the authentication method from your security team first. Development installation must follow your browser policies.

## 1. Build

```sh
npm install
npm run build
```

## 2. Install the bridge

```sh
npm run bridge:install
```

This writes only to your home directory:

- `~/.local/share/orbit-ai`: the bridge and MCP server
- `NativeMessagingHosts/com.orbit_ai.bridge.json` for each Chrome or Chromium profile found
- `~/.config/orbit-ai/config.json`: the development policy, if there is no configuration yet

Run it again after every build, or after moving Node.js or Claude Code.

## 3. Configure Claude authentication

The bridge uses whatever method Claude Code is configured with and compares it with `claude.allowedAuthentication`. The default allows API keys, Amazon Bedrock, Google Vertex AI, Microsoft Foundry and an enterprise gateway.

Signing in with a Claude subscription is **blocked by default**. Anthropic does not allow third-party products to offer claude.ai login without prior approval. If your company has confirmed that its use is permitted, add `"claudeSubscription"` to the list.

Chrome does not load your shell profile. Set provider variables where desktop applications can see them, or in the `env` section of the managed Claude Code settings. Personal and project Claude Code settings are ignored by the bridge.

## 4. Load the extension

1. Open `chrome://extensions` and turn on Developer mode.
2. Select **Load unpacked** and choose `dist/extension`.
3. Check that the ID matches the one printed by the installer.

## 5. Test the connection

1. Run `npm run demo` and open <http://localhost:4200>.
2. Select the Orbit AI icon. The panel shows **Connected**.
3. Select **Allow access** and accept Chrome's prompt.
4. Select an element, or ask "Click the search button".

## 6. Terminal sessions (optional)

```sh
npm run mcp:register
```

This adds the `orbit-browser` server to your user-level Claude Code configuration. It works while a side panel is open and `claude.allowTerminalSessions` is on.

## Browser tests

`npm run test:e2e` needs Chrome for Testing or Chromium, because branded Chrome does not load test extensions from the command line.

```sh
npx browsers install chrome@stable --path ~/.cache/orbit-cft
ORBIT_TEST_BROWSER=<path to chrome> npm run test:e2e
```

If Ubuntu reports "No usable sandbox", also set `CHROME_DEVEL_SANDBOX=/opt/google/chrome/chrome-sandbox`.

## Production

1. Publish the extension through your approved channel and force-install it by policy.
2. A new signing key gives a new extension ID. Install the bridge with `ORBIT_EXTENSION_ID=<id>`.
3. Deploy `/etc/orbit-ai/config.json`, owned by root and writable only by root.
4. Deploy the same rules as Chrome managed policy for the extension.

## Uninstall

```sh
npm run mcp:register -- --remove
npm run bridge:uninstall
```

Your configuration in `~/.config/orbit-ai` is kept.
