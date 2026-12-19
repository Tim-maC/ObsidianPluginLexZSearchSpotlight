# Search Spotlight

An Obsidian plugin that makes search hits easy to see, inspired by the classic Evernote desktop app.

- **Every hit, not just the current one.** When you search inside a note (Ctrl+F), every hit in the whole note is highlighted. That includes hits inside words: "siege" also lights up in "besieged". The highlights stay for as long as the term is in the search bar.
- **Hit marks on a wider scrollbar.** Marks on the scrollbar show where the hits are in the whole note, including parts that are off screen. Where hits pile up, the mark is darker. The scrollbar can be made wider (2× by default) so it is easier to see and grab.
- **Outline.** Headings in the Outline panel that contain the term are highlighted too, and its scrollbar gets marks. The Outline's own filter box keeps working as before.
- **Selected text.** Select a word and its other occurrences in the note light up (in orange by default). Optionally they also get scrollbar marks. Where search hits and the selection meet, their colours blend.
- **Compatibility.** You can leave Obsidian's own vault-search and Outline-filter highlighting as they are, recolour them, or turn them off. You can also let the vault search term drive the highlighting when the note's own search bar is closed.

Everything has a setting: colours, transparency, match case, ignore accents, scrollbar width, shading, minimum selection length and more.

![Every hit of "siege" highlighted in the note and in the Outline, with hit marks on both scrollbars](docs/search-hits.png)

![Other occurrences of the selected word "castle" highlighted](docs/selection.png)

## Install (manual, until it is in the community directory)

1. In your vault, create the folder `.obsidian/plugins/lexz-search-spotlight/`.
2. Copy `main.js`, `manifest.json` and `styles.css` from a release (or from a build) into it.
3. In Obsidian: **Settings → Community plugins**, turn on **Search Spotlight**.

Desktop only.

## Limits

- **Editing view only.** It works in Live Preview and Source mode, not yet in Reading view.
- **Some blocks in Live Preview aren't highlighted.** Live Preview draws tables and some embeds as separate blocks, so their text is not highlighted. Their hits still get scrollbar marks.
- **It relies on Obsidian internals.** The in-note search bar, the Outline view and the vault-search view have no public plugin API. The plugin reads them carefully and does nothing rather than break if they change. They were checked against Obsidian 1.15.1.
- **Turning off vault-search highlighting goes a bit wider.** Obsidian uses the same flash effect when you jump to a heading or block, so that effect is turned off too.

## Development

    npm install
    npm run dev        # rebuild on every save; copies the build into ../test-vault
    npm run build      # type-check and build for release
    npm test           # unit tests (node:test)
    npm run lint       # Obsidian's review rules (eslint-plugin-obsidianmd)
    npm run testnotes  # write made-up test notes into ../test-vault

The build copies `main.js`, `manifest.json` and `styles.css` into `../test-vault/.obsidian/plugins/lexz-search-spotlight/`. Set `LSS_PLUGIN_DIR` to copy them somewhere else. Use the Hot-Reload plugin in the test vault to reload after each build.

## Licence

MIT © 2026 LexZ
