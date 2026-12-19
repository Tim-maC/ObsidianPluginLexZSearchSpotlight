# Changelog

## 1.0.3

README: icon at the top. No change to the plugin itself.

## 1.0.2

- Scrollbar marks now line up with the scrollbar thumb: when a hit is on screen, its mark sits inside the thumb, whatever the thumb's size or theme. Hits inside long wrapped paragraphs are placed where they are in the paragraph, not at its start.
- Marks no longer shift while you scroll; they update once, after scrolling stops.

## 1.0.1

No more `!important` in the stylesheet: the plugin now overrides theme and plugin styles through more specific selectors and CSS variables, as Obsidian's review recommends. No visible change.

## 1.0.0

First public release. Highlights every hit of the in-note search, marks hits on a wider scrollbar with density shading, highlights the term in the Outline, highlights other occurrences of selected text, blends colours where they meet, and offers compatibility options for Obsidian's own highlighting and other plugins.
