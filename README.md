# AliExpress - Hide Choice / Bundles

A small browser extension (Manifest V3) that adds a floating button to AliExpress search pages. Each click cycles through:

`ALL` -> `HIDE CHOICE` -> `HIDE BUNDLES` -> `HIDE BOTH`

The selected mode is remembered, and the button shows how many cards are hidden. Everything runs locally in the page. The extension makes no network requests and needs no special permissions.

This is an independent project and is not affiliated with or endorsed by AliExpress.

## Install (Chrome, Brave, Edge)

1. Click **Code** -> **Download ZIP** on this page, then extract it to a folder you will keep (the browser loads the extension from there).
2. Open `chrome://extensions` (Brave: `brave://extensions`, Edge: `edge://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the extracted folder.
5. Open an AliExpress search and refresh the page. The button appears at the bottom right.

To update, download the new version over the same folder and click the reload icon on the extension card.

## How it works

- Finds product cards with `.search-item-card-wrapper-gallery` (fallback: `.search-card-item`, then any product link).
- **Bundles:** the card links to a `BundleDeals` URL, or its text contains a known bundle phrase.
- **Choice:** the card has the known Choice badge image, or a generic fallback (an image or class containing "choice", or a "Choice" text label).
- Hiding uses a data attribute plus a CSS rule, and every card is re-checked on each scan, because AliExpress reuses card elements when paging.

## If Choice cards are not hidden

AliExpress changes its markup from time to time. In `content.js`, set `DEBUG = true`, reload the extension and the page. Matched cards get a red outline instead of being hidden. Inspect a Choice card's badge and update `CHOICE_IMG_ID` or the selectors.

## Credits

Selectors and detection ideas were learned from these open-source projects:

- [AliExpress - Bundle Deals Filter](https://greasyfork.org/en/scripts/555552-aliexpress-bundle-deals-filter) by Sergi0 (MIT): Choice badge image id and bundle phrases.
- [AliExpress-No-Combo-Deals](https://github.com/danielrosehill/AliExpress-No-Combo-Deals) by Daniel Rosehill (MIT): `BundleDeals` link detection and the card-reuse caveat.
- [AliExpress-Dollar-Express-Block](https://github.com/jwidess/AliExpress-Dollar-Express-Block) by jwidess: card selector with fallback.

## License

MIT, see [LICENSE](LICENSE).
