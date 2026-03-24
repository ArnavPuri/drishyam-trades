# Drishyam - Visualize Trades

## Project Overview
Chrome extension (Manifest v3) for Zerodha Kite that analyzes daily trades and displays a P&L summary overlay on the orders page.

## Tech Stack
- Vanilla JavaScript (ES6+), CSS3
- Chrome Extension APIs (Manifest v3)
- No build tools, no package manager, no external dependencies

## Project Structure
```
├── manifest.json          # Chrome extension manifest (v3)
├── background.js          # Service worker for browser action
├── scripts/
│   └── content.js         # Core trade parsing, analysis, and UI rendering
├── tableStyles.css        # Styles for overlay UI (summary card + trade table)
├── logo192.png            # Extension icon
├── logo512.png            # Extension icon
└── README.md
```

## Key Architecture
- **Content script** (`scripts/content.js`) injects into `https://kite.zerodha.com/orders*`
- Parses order table rows from Kite's DOM, groups BUY/SELL orders by instrument into `Trade` objects
- Renders two fixed-position overlays: summary card (left) and trade table (right)
- **Background script** (`background.js`) handles browser action click events

## Development
1. Go to `chrome://extensions`, enable Developer Mode
2. Click "Load Unpacked" and select this folder
3. Navigate to https://kite.zerodha.com/orders to see the overlay

## Testing
No automated tests. Manual testing on the Kite orders page.

## Important Notes
- CSS selectors are scoped to `.summary-card` to avoid polluting the host page
- The `Trade` class handles partial fills and order averaging
- `runningPnL` is reset in `tradeOverview()` before rendering
