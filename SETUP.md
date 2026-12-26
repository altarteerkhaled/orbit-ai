# Set up and update Orbit AI

## Before you start

You need:

- Linux with Google Chrome 120 or newer
- Node.js 20.19 or newer (24 recommended)
- Claude Code, installed and signed in

Get your security team's approval for the extension and the Claude sign-in method first.

## First setup

**1. Get the project and install the bridge**

```sh
git clone https://github.com/altarteerkhaled/orbit-ai.git
cd orbit-ai
nvm use 24
npm install
npm run build
npm run bridge:install
```

Without `nvm`, skip that line and check your version with `node --version`.

**2. Load the extension in Chrome**

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Select **Load unpacked** and choose the `dist/extension` folder.

Keep the project folder where it is. Chrome loads the extension from there.

**3. Try it on the demo website**

```sh
npm run demo
```

1. Open <http://localhost:4200>.
2. Select the puzzle icon in Chrome, then **Orbit AI**.
3. Wait for **Connected**, then select **Allow access**.
4. Type `Click the search button` and select **Approve**.

## Add your websites and projects

Edit `~/.config/orbit-ai/config.json`. The installer creates it.

```json
{
  "features": { "sourceCodeAccess": true, "sourceCodeEditing": true },
  "browser": {
    "allowedOrigins": ["http://localhost:4200"],
    "allowNavigation": true,
    "allowClick": true,
    "allowTextInput": true
  },
  "claude": { "projectRoots": ["~/projects"] }
}
```

- `allowedOrigins`: the websites Orbit AI may work on.
- `projectRoots`: every folder directly inside these becomes a project you can choose.

Save the file, then select **Settings → Reconnect** in the panel. Every setting is explained in the [documentation PDF](docs/Orbit-AI-Overview.pdf), under Settings.

## Update to a new version

**1. Get and install the new version**

```sh
cd orbit-ai
git pull
nvm use 24
npm install
npm run build
npm run bridge:install
```

**2. Reload it in Chrome**

1. Open `chrome://extensions`.
2. Select the round **reload** arrow on the Orbit AI card.
3. Refresh the website you are working on.
4. Close the Orbit AI panel and open it again.

You do not need **Load unpacked** again. Your settings file is kept.

## What to do after a change

| You changed | Do this |
|---|---|
| `~/.config/orbit-ai/config.json` | **Settings → Reconnect** in the panel |
| Orbit AI's own code, or you ran `git pull` | All the steps in [Update to a new version](#update-to-a-new-version) |
| The Node.js or Claude Code location | `npm run bridge:install`, then **Settings → Reconnect** |
| The project folder's location | `npm run bridge:install`, then **Load unpacked** again |

## Problems

| You see | Do this |
|---|---|
| The local bridge is not installed | Run `npm run bridge:install`, then select **Retry** |
| Configuration restricted | Read the message. Fix the settings file, or sign in to Claude Code with an approved method |
| Not connected after an update | Run `npm run bridge:install` and reload the extension, so both have the same version |
| The website is not approved | Add it to `allowedOrigins`, then **Settings → Reconnect** |
| Orbit AI does not react on a page | Refresh the page, then select **Allow access** if it is shown |

Personal Claude logins are blocked by default. See Installation in the [documentation PDF](docs/Orbit-AI-Overview.pdf).

## Remove it

```sh
npm run bridge:uninstall
```

Then select **Remove** on the Orbit AI card in `chrome://extensions`. Your settings in `~/.config/orbit-ai` are kept.
