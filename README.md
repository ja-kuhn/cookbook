# Our Cookbook

A single-file recipe app for two people. Paste a recipe from Claude or ChatGPT, tweak the preview, save. It syncs between phones through a private GitHub Gist.

| File | What it is |
|---|---|
| `index.html` | The whole app: HTML, CSS, JS. Works offline, with no build step. |
| `add-recipe.js` | Terminal helper: `pbpaste \| node add-recipe.js` |
| `cookbook.json` | *(optional, created by the CLI)* merged into the app on every load |

## 1. Host it on GitHub Pages (about 2 minutes)

1. Go to **github.com/new** and create a repo, e.g. `cookbook`. Make it **Public** (free Pages needs a public repo; your recipes live in a *secret* Gist, not in the repo).
2. On the new repo page, click **uploading an existing file**, drag in `index.html` and `add-recipe.js`, then click **Commit changes**.
3. Go to **Settings → Pages**. Under *Build and deployment*, set Source to **Deploy from a branch**, Branch to **main** and folder **/ (root)**, then click **Save**.
4. Wait about 60 seconds and refresh. Your link appears at the top:
   `https://<your-username>.github.io/cookbook/`

Text that link to your partner. On iPhone: open it in Safari, tap **Share → Add to Home Screen** and it behaves like an app.

## 2. Turn on shared sync (one time, on your device)

1. Open the app, tap the **gear** icon, then **Create a GitHub token**. The link pre-selects only the `gist` scope. Pick an expiration and click **Generate token**.
2. Paste the token, then click **Create shared Gist**. This uploads your current recipes to a new secret Gist.
3. Click **Copy partner link** and text it to your partner. When they open it, the app asks "Connect this device?", they tap OK, and you're both on the same cookbook.

After that, every add, edit, favorite, or delete syncs within a couple of seconds. Each device also pulls changes every 45 seconds and whenever the app comes back to the foreground. If you both edit the *same* recipe at the same moment, the most recent save wins.

> The partner link contains the token. A private text message is fine; don't post it publicly. If it ever leaks, delete the token at github.com/settings/tokens and make a new one.

## 3. Terminal helper (`add-recipe.js`)

Requires Node 18+ (Windows: `winget install OpenJS.NodeJS.LTS`).

```bash
pbpaste | node add-recipe.js                   # macOS
node add-recipe.js --clip --tags "Mains"       # any OS, reads the clipboard itself
node add-recipe.js recipe.md --fav             # from a file
node add-recipe.js --clip --dry-run            # just show what it parsed
```

```powershell
Get-Clipboard | node add-recipe.js             # Windows PowerShell
```

Where recipes go:

* **Shared Gist (recommended):** set these once in your shell profile:
  ```bash
  export COOKBOOK_GIST_ID=<the Gist ID shown in the app's Sync settings>
  export COOKBOOK_TOKEN=<the same gist-scoped token>
  ```
  On Windows, use `setx COOKBOOK_GIST_ID ...` and `setx COOKBOOK_TOKEN ...`. If you use the GitHub CLI (`gh`), the token is picked up automatically.
* **No Gist set:** the recipe is appended to `cookbook.json` next to the script. Commit and push it to the Pages repo and the app merges it in on the next load.

The CLI loads its parser directly out of `index.html`, so it always parses exactly like the app.

## Features

* **Smart Paste:** pulls out the title, prep/cook/total time, servings, macros (calories, protein, carbs, fiber, fat, sat fat, sugar, sodium), ingredients with sub-groups, steps, and chef's notes. It strips chat filler like "Sure! Here's…" or "Let me know if…" and handles markdown, tables, emoji, and unicode fractions. Shows an editable preview before saving.
* **Kitchen mode:** a *Keep screen awake* toggle (Screen Wake Lock: Safari 16.4+, Chrome, Edge). Tap ingredients and steps to check them off; the next step stays highlighted.
* **Scaling:** ½×, 1×, 1½×, 2× rescale quantities, including `1 1/2`, `½`, `2–3`, `1.5`, and `200g`, and the servings count.
* **Find things:** instant search across titles, ingredients, and tags; tag pills; ★ Favorites; Cooked Recently (tap **Mark as cooked**).
* **Print:** clean print layout without buttons or navigation.
* **Backup:** Export and Import JSON in the settings panel. Import merges and never wipes anything.
