# Kuhn Cookbook

A single-file recipe app for the family. Paste a recipe from Claude, ChatGPT, or Gemini, tweak the preview, and save. Recipes are stored in a **private** GitHub repo, so only people you invite can see them.

| File | What it is |
|---|---|
| `index.html` | The whole app: HTML, CSS, JS. Works offline, with no build step. |
| `add-recipe.js` | Terminal helper: `pbpaste \| node add-recipe.js` |

**What's public and what isn't:** this repo (`cookbook`) is public because free GitHub Pages requires it, but it only holds app code. Your recipes live in a separate **private** repo (`cookbook-data`). A stranger who opens the site sees an empty cookbook with two sample recipes.

## 1. Host the app on GitHub Pages (done)

Live at **https://ja-kuhn.github.io/cookbook/**. Repo **Settings → Pages**: Deploy from a branch, **main**, **/ (root)**.

## 2. Turn on the private shared cookbook (one time, on your device)

1. **Create the private data repo:** go to github.com/new, name it `cookbook-data`, choose **Private**, and click **Create repository**. It can stay empty.
2. **Create your token:** go to github.com/settings/personal-access-tokens/new (Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token).
   - **Token name:** e.g. "Cookbook – me"
   - **Expiration:** your choice
   - **Repository access:** *Only select repositories* → `cookbook-data`
   - **Permissions → Repository permissions → Contents:** **Read and write**
   - Click **Generate token** and copy it (`github_pat_…`).
3. **Connect:** open the app, tap the **gear** icon, check that the repo says `ja-kuhn/cookbook-data`, paste your token, and click **Connect**. The status turns green.

## 3. Invite family (no GitHub account needed for them)

Make **one token per person**, with the same steps as above:

- **Can edit** (e.g. your wife): Contents → **Read and write**
- **View only** (e.g. parents): Contents → **Read-only**

Then, in the app: gear → **Invite family** → enter their name, paste *their* token, pick **Can edit** or **View only**, and click **Copy invite link**. Text them the link. When they open it, they tap OK and they're in.

- To remove someone, delete *their* token on GitHub (Settings → Developer settings → Fine-grained tokens). Nobody else is affected.
- When a token expires, regenerate it and send that person a new invite link.
- Invite links contain the token, so send them privately (a text is fine).
- View-only devices can browse, search, scale, check off, and print, but they can't add, edit, delete, favorite, or mark as cooked.
- If someone gets an "edit" link with a read-only token, their device switches to view-only automatically.

**How sync works:** changes save to the private repo about a second after you make them. Every device pulls updates every 45 seconds and whenever the app comes back to the foreground. If two people edit the *same* recipe at once, the most recent save wins. Every save is a commit in `cookbook-data`, so you have full history and can undo anything on GitHub.

On iPhone: open the link in Safari → **Share → Add to Home Screen**.

## 4. Terminal helper (`add-recipe.js`)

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

To send recipes straight to the private cookbook, set these once:

```powershell
setx COOKBOOK_REPO "ja-kuhn/cookbook-data"
setx COOKBOOK_TOKEN "github_pat_..."           # a Read and write token
```

Without them, recipes are saved to `cookbook-import.json` on your computer; load it with gear → **Import JSON**. That file is git-ignored, so it never ends up in this public repo.

## Features

* **Smart Paste:** pulls out the title, times, servings, macros (calories, protein, carbs, fiber, fat, sat fat, sugar, sodium), ingredients with sub-groups, steps, and chef's notes. It strips chat filler and shows an editable preview before saving.
* **Kitchen mode:** a *Keep screen awake* toggle, plus tap-to-check ingredients and steps.
* **Scaling:** ½×, 1×, 1½×, 2× rescale quantities, including fractions, ranges, decimals, and grams.
* **Find things:** instant search; tag pills (High-Protein, High-Fiber, Quick Weeknight, Mains, Sides, Breakfast, Baking); ★ Favorites; Cooked Recently.
* **Print:** clean print layout. **Backup:** Export and Import JSON (import merges and never wipes anything).
