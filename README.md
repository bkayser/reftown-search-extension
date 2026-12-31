# reftown-search-extension

A browser extension that adds a plain-language search box to RefTown's Games and Officials pages.

<img src="docs/search-box.png" width="900" alt="The search box on RefTown's Officials Directory page, with a typed request and its results. The official's details are covered.">

[Watch the demo](demo/reftown-search-demo.mp4) (95 seconds, no sound): seven searches typed on the live site, with
personal details blurred.

> [!WARNING]
> This is a personal experiment. It is unofficial, unsupported and not affiliated with RefTown, and it
> comes with no warranty. Read the [disclaimer](#disclaimer) before you use it.

## Install

Whichever browser you use, first build the extension, which needs Node.js:

    npm install
    npm run build

Then follow the steps for your browser, [get an API key](#get-a-claude-api-key), and save it from the
extension's toolbar icon. Each browser keeps its own copy of the key. The search box appears on
Schedule > Games and Directories > Officials on RefTown.

### Chrome (tested)

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick the `dist` folder.

After a `git pull`, run `npm install && npm run build` again, click the reload arrow on the
extension's card, and reload the RefTown page.

### Safari (tested)

For your own Mac; needs Xcode.

1. Once only: in Xcode > Settings > Accounts add your Apple ID (a free one will do), select its team,
   click **Manage Certificates**, and add an **Apple Development** certificate.
2. Run `npm run build:safari`. It wraps the extension in an app, signs it, installs it as
   `/Applications/RefTown Search.app` and opens it.
3. Turn the extension on in Safari > Settings > Extensions, and allow it on reftown.com.

After a `git pull`, run `npm install && npm run build:safari`. Run it again too when the certificate
runs out (the command prints the date).

Safari has no `storage.local.setAccessLevel`, so there the extension's own content script could read
the API key. RefTown's page still can't.

### Edge (untested)

Edge is built on Chromium, so the Chrome build should work, but nobody has tried it.

1. Open `edge://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick the `dist` folder.

After a `git pull`, run `npm install && npm run build` again, click **Reload** on the extension's
card, and reload the RefTown page.

## Get a Claude API key

The extension sends each search to Claude with your own API key, and Anthropic bills you for what it
uses. API use is billed separately from a Claude subscription, and a Claude login won't work in place
of a key. Steps checked against Anthropic's documentation in December 2026.

1. Sign in to the [Claude Console](https://platform.claude.com/). If you're new to Claude, create an
   account there. You don't need a Claude subscription.
2. Pay for API use. On the [Billing](https://platform.claude.com/spending/billing) page, buy credits;
   the minimum is $5. If you have a Max, Ultra or Team plan, you may not need to: those plans include
   [monthly API credits](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers),
   claimed under Settings > Billing on claude.ai (on a Team plan, by an owner). Free and Pro plans don't.
3. Set a low **Monthly spend limit** on the
   [Spend limits](https://platform.claude.com/spending/spend-limits) page.
4. On the [API keys](https://platform.claude.com/keys/api-keys) page click **Create key**. If it first
   offers other ways to connect, click **Somewhere else**. Name the key, link it to your own name, and
   for **Scope** pick a single workspace; a key scoped to **Organization** won't work here. When the key
   expires you'll need a new one.
5. Copy the key, which starts with `sk-ant-`. The Console shows it only once.
6. Click the extension's toolbar icon, paste the key and click **Save**. Reload any open RefTown page.

If you use Claude through an employer, an administrator may have to create the key. Anthropic's own
instructions are at [Get your Claude API key](https://platform.claude.com/docs/en/get-api-key).

## How it works

1. `extension/content.js` draws the box and reads the form's menus and name lists off the page
   (`src/page.js`). What only the other page has is fetched from there and kept 30 minutes per tab.
2. `extension/background.js` holds the API key and sends the request to Claude with the field
   list (`src/fields.js`, `src/prompt.js`). It gets back labels and typed names
   (`src/schema.js`), never RefTown parameters.
3. `src/build.js` checks every value, matches names to RefTown ids (`src/names.js`) and builds
   the search, display settings included. Anything it can't match stops the search with a message.
4. A request can be typed on either page. The model first says which page it belongs on, and
   `src/route.js` has it read again with the other page's fields when needed; the results open there.
5. RefTown lists games earliest first, so for "the last 10 games" `latestGames()` in
   `src/collect.js` counts the matches and opens the end of the list.
6. For officials picked by their games, `src/collect.js` runs the games search first and gathers
   the officials' ids; `withOfficials()` then restricts the roster to them.

**Recent searches** under the box lists the last ten that ran, separately for Games and Officials
(`src/history.js`), in Chrome's local extension storage. Picking one the same day reuses the
model's answer; on a later day, or after a new build, the words go to the model again so that
"this weekend" and the like are right. RefTown is always searched afresh.

The lists of officials, teams and locations stay in the browser. Claude gets the words typed,
the menu choices and the competition names. The extension only runs searches and
changes nothing on RefTown.

## Tests

    npm test               # no network
    npm run test:browser   # the built extension in Chromium, stand-in RefTown; needs Playwright
    npm run eval           # sends eval/cases.js to Claude; signs in with `ant auth login`,
                           # or ANTHROPIC_API_KEY from the shell or a .env file here (git ignores it).
                           # ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
    npm run eval -- --runs=5 claude-haiku-5-5 claude-sonnet-5-6   # compare models

Use made-up people in tests and cases. Real officials are often minors.

## RefTown behavior the code depends on (checked on the live site, 2026-12-29)

- Without `Search=Search`, the user's saved filters are merged in.
- Columns are exactly the `Show*` flags sent; none sent means none shown.
- A sort that isn't on RefTown's own list silently becomes Date/Time.
- `schoolor=1` ORs payor and location too, so "either side" can't be combined with them.
- Long URLs get a 404 (5,316 characters failed, 1,773 worked). A roster search sent by POST worked with 930 ids.

## Disclaimer

- This extension is an experiment, shared as is. It isn't advertised, promoted, sold or supported.
- It is not officially supported or endorsed by the owners of reftown.com.
- Use of this extension is subject to RefTown's
  [terms and conditions](https://reftown.com/termsconditions.asp).
- The author makes no assurances that it is correct. Use it at your own risk.
- A search can be wrong or incomplete without saying so. Check anything that matters against
  RefTown's own search form.
- It can stop working whenever RefTown changes its pages, and nobody has promised to fix it.
- Each search sends the words you type to Anthropic under your own account. You assume all privacy
  risks of using Anthropic's services to perform searches.
- Names you type in a search go to Anthropic too, and many officials are minors. Handling officials'
  information properly, under your association's rules, is up to you.
- Anthropic bills each search to your own account. What it costs is your responsibility.

## License

Copyright 2026 Bill Kayser. [PolyForm Strict License 1.0.0](LICENSE.md): you may use this for
noncommercial purposes, but not distribute it, change it or build on it.
