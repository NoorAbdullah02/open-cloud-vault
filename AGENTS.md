# Project instructions

## Browser: use Obscura

This machine has **Obscura** (https://github.com/h4ckf0r0day/obscura) installed at
`~/.local/bin/obscura` (v0.2.7, x86_64 Linux, render + stealth build). Prefer it over
Chromium/Playwright/Puppeteer whenever a browser is needed for browsing, JS-rendered
pages, scraping text/links, or taking screenshots.

```shell
# page text / HTML / links / markdown
obscura fetch https://example.com --dump text --quiet
obscura fetch https://example.com --dump links --quiet

# JS evaluation
obscura fetch https://example.com --eval "document.title"

# screenshot (PNG)
obscura fetch https://example.com -s /tmp/page.png --quiet

# local dev servers (SSRF guard blocks private IPs unless allowed)
obscura fetch http://127.0.0.1:3000 --allow-private-network --dump text --quiet

# CDP server for Playwright/Puppeteer
obscura serve --port 9222 --stealth
```

Keep screenshots in the system temp folder, not in the repo.

## Commit attribution

Only the repository owner (Sheikh Noor Abdullah) appears as author or co-author.
Never add "Generated with ..." footers or `Co-Authored-By` trailers for tools,
agents or bots.
