# Murder Mystery App

Expo Router app for a browser-friendly murder mystery game. Players can join
teams, scan QR codes, unlock clues, and open minigames. Progress is synced with
Supabase.

## Setup

Install dependencies:

```bash
npm install
```

Create a local `.env` with only client-safe Supabase values:

```bash
EXPO_PUBLIC_SUPABASE_URL=your-project-url
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Do not put Supabase service role keys or other private secrets in the frontend.

## Development

Start the Expo dev server:

```bash
npm run start
```

Run the browser build locally:

```bash
npm run web
```

Export the static web app:

```bash
npm run export:web
```

The exported site is written to `dist`.

## QR Scanning On Web

The web scanner uses the browser camera through `getUserMedia` and requests the
rear camera when available. Camera access requires HTTPS in production, or
`localhost` during development.

QR scans still call:

```ts
supabase.functions.invoke('scan-qr', { body: { token } })
```

The frontend uses only `EXPO_PUBLIC_SUPABASE_URL` and
`EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

## Deploy To Vercel

1. Create a new Vercel project from this repo.
2. Set environment variables:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
3. Use build command:

   ```bash
   npm run export:web
   ```

4. Use output directory:

   ```text
   dist
   ```

If direct visits to nested routes 404, add a fallback rewrite to serve
`/index.html`.

## Deploy To Netlify

1. Create a new Netlify site from this repo.
2. Set environment variables:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
3. Use build command:

   ```bash
   npm run export:web
   ```

4. Use publish directory:

   ```text
   dist
   ```

If direct visits to nested routes 404, add this redirect rule:

```text
/* /index.html 200
```
