<p align="center"><img src="docs/icon.png" width="160" alt="Search Spotlight icon: a search for &quot;spotlight&quot;, its hits highlighted in the text, and hit marks on a wide scrollbar"></p>

# Search Spotlight

**See every search hit at once, in the note and on the scrollbar.** Inspired by the classic Evernote desktop app.

Obsidian's in-note search (Ctrl+F) marks only the current hit. Search Spotlight highlights all of them, shows where they are in the whole note with marks on a wider scrollbar, and highlights the term in the Outline too.

![Every hit of "siege" highlighted in the note, inside words too, with the current hit outlined. The Outline highlights the headings that contain it, and both scrollbars carry hit marks, darker where hits cluster.](docs/search-hits.png)

## Features

### Every hit, not just the current one
- Typing in the note's search bar highlights **every hit in the whole note**, for as long as the term is in the bar.
- **Hits inside words count:** "siege" also lights up in "be**siege**d" and "**Siege**s".
- By default it **ignores case and accents**: "apercu" finds "aperçu". Both are options.
- The current hit gets a **contour**. You choose its colour, thickness and style, put it around every hit, or turn it off.

### Hit marks on a wider scrollbar
- **Marks on the scrollbar** show where the hits are in the whole note, including the parts that are off screen.
- **Darker where hits cluster**, like a heat map, so you can see at a glance where a term is discussed most.
- The scrollbar can be **wider**: 2× by default, set separately for notes and the Outline. Its thumb can be **squarer**, with your choice of corner rounding.

### The Outline joins in
- Headings that contain the term are highlighted in the Outline panel, and its scrollbar gets marks too.
- The Outline's own filter box keeps working as before.

### Selected text
- **Select a word and its other occurrences light up**, in a colour of their own, including the word you selected.
- **Where a search hit and the selection meet, the colours blend** into one darker mix, in the text and on the scrollbar.
- Selecting exactly the term you're searching for doesn't highlight it twice.

![Searching "siege" while "besieged" is selected: the occurrences of "besieged" are orange, and the "siege" inside them shows the blended colour.](docs/selection-blend.png)

### Make it yours
Every part has a setting: colours (with a hex field you can paste into), transparency, match case, accents, contour, scrollbar width and thumb, mark shading, minimum selection length and more. Every setting has a plain description.

![The same note in a dark theme: a dashed contour around every hit, an amber hit colour, and a 3× scrollbar with square corners.](docs/customised-dark.png)

![The settings page.](docs/settings.png)

### Plays well with others
- **Obsidian's own highlighting:** leave Obsidian's vault-search and Outline-filter highlighting as they are, recolour them to match, or turn them off.
- **Other plugins:** it can take over from other plugins that colour selected text over its own colour.
- **Vault search (optional):** the term from the vault search panel can drive the highlighting when the note's own search bar is closed.

## Install

From Obsidian: **Settings → Community plugins → Browse**, search for **Search Spotlight**, then **Install** and **Enable**.

Manually:
1. Create `.obsidian/plugins/lexz-search-spotlight/` in your vault.
2. Copy `main.js`, `manifest.json` and `styles.css` from the latest release into it.
3. Enable the plugin under **Settings → Community plugins**.

Desktop only.

## Limits

- **Editing view only.** It works in Live Preview and Source mode, not in Reading view.
- **Some blocks in Live Preview aren't highlighted.** Live Preview draws tables and some embeds as separate blocks, so text inside them isn't highlighted. Their hits still get scrollbar marks.
- **It relies on Obsidian internals.** The in-note search bar, the Outline and the vault search have no public plugin API, so the plugin reads them carefully. If an Obsidian update changes them, the plugin does nothing rather than break, and gets a fix.
- **Turning off vault-search highlighting goes a bit wider.** Obsidian uses the same flash effect when you jump to a heading, so that is turned off too.

## Privacy

No network access, no telemetry, no accounts. Everything happens on your computer.

## Support

Found a bug or have an idea? Open an issue on GitHub.

If Search Spotlight helps you, you can buy me a coffee on [Ko-fi](https://ko-fi.com/lexzeiner). Thank you!

## Development

    npm install
    npm run dev        # rebuild on every save; copies the build into ../test-vault
    npm run build      # type-check and build for release
    npm test           # unit tests (node:test)
    npm run lint       # Obsidian's review rules (eslint-plugin-obsidianmd)
    npm run testnotes  # write made-up test notes into ../test-vault

## Licence

MIT © 2026 LexZ
