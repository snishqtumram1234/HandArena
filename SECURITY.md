# Security and privacy

## What happens to your camera

- Video is processed on your own computer. It is never recorded, saved or uploaded.
- The camera starts only when you press **Start camera**. **Camera off (V)** stops it at any time. The microphone is never requested.
- There are no accounts, cookies, ads or analytics.
- The browser stores only two things: your finger settings (a few numbers) and the arena you chose.

## How the game protects this

- A strict Content-Security-Policy lets the page run and contact only its own files.
- Hand tracking runs in a separate worker. It can load exactly three files, and each is compared with a known SHA-256 fingerprint before use. Other ways for it to reach a network are switched off.
- The local servers send strict headers: no embedding in other sites, no microphone or location, no referrer.
- `npm run dev` and `npm run preview` are reachable only from your own computer.
- Dependencies have exact versions and may not run install scripts. Every push is tested, audited and scanned with CodeQL.

## Limits

- If you put the game on a web host, set the headers from `vite.config.ts` there too. The page's own policy still applies without them, but it cannot stop other sites from embedding the game.
- The game cannot protect you from a harmful browser extension or an infected computer.

## Reporting a problem

Please do not describe a security hole in a public issue. Use **Report a vulnerability** in this repository's **Security** tab. If that button is missing, open an issue that only asks for a private contact.
