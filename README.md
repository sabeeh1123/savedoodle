# savedoodle® — Independent Sketchbook Media Archiver

An animated, doodle-styled web application for archiving **Short Reels**, **HD Video & Shorts**, **Pin Boards**, **TikTok**, **X/Twitter**, **Reddit**, **Threads**, **Facebook**, **Vimeo**, and **SoundCloud** links.

## Option 1: Run Full Engine Locally (`yt-dlp` + `ffmpeg`)

```bash
npm install
npm start
```

Open [http://localhost:3456](http://localhost:3456).

The backend requires Node.js 22 or newer so yt-dlp can use Node to solve YouTube's JavaScript player challenges. It uses yt-dlp nightly builds to pick up YouTube extractor fixes between stable releases.

For public Instagram Reels and posts, optionally set `FASTSOCIAL_API_KEY` in the backend environment. FastSocial's free plan currently includes 50 credits per month and `/v1/media` costs 1 credit per lookup; keep the key server-side. Without the key, the existing yt-dlp and Instagram embed fallbacks remain active. See the [FastSocial API docs](https://fastsocial.co/instagram-api/docs).

## Option 2: Deploy to Vercel

The repository includes [vercel.json](vercel.json), which publishes the `web/` frontend and routes `/api/*` to the serverless API:

1. Import this repository into Vercel and keep the project root set to this directory.
2. Use the **Other** framework preset. No build command is required; the output directory is `web`.
3. Deploy. To enable the full yt-dlp backend features, set `BACKEND_API_URL` in the Vercel project environment variables to a publicly reachable backend URL and redeploy.

Vercel's serverless API supports public-link inspection and direct media links, but does not include the yt-dlp/FFmpeg engine or persistent async download jobs. Configure `BACKEND_API_URL` for those features.

To use FastSocial directly in Vercel's serverless API, also set `FASTSOCIAL_API_KEY` in the Vercel project environment. If Vercel forwards Instagram requests to a backend, set the key on that backend instead.

## Option 3: Deploy to Netlify (Git / Netlify CLI — Recommended)

The repository includes [netlify.toml](netlify.toml) and a serverless API at [netlify/functions/api.js](netlify/functions/api.js) (`publish = "web"`, `node_bundler = "esbuild"`):

```bash
npm install -g netlify-cli
netlify deploy --prod
```

Or push this folder (`public/`) to GitHub and connect it in Netlify — Netlify automatically reads `netlify.toml`, builds `web/`, and deploys `/api/*` via Netlify Functions.

> **Note:** Netlify Functions run in a serverless environment without `yt-dlp.exe` / `FFmpeg`. YouTube may also block serverless requests with a bot check. For reliable YouTube downloads, 4K muxing, clip trimming, or TikTok/X/Reddit/SoundCloud, point **Custom Backend API URL** (inside **Engine & Cookies**) to a public `server.js` backend with yt-dlp and FFmpeg, or set `BACKEND_API_URL` in Netlify environment variables.

## Option 4: Cloudflare Container Backend

The Cloudflare Container runs the full Node backend with yt-dlp and FFmpeg. Container usage may incur Cloudflare charges, and YouTube can still challenge Cloudflare egress IPs.

1. Install Docker Desktop and keep it running.
2. From this folder, install dependencies and authenticate locally:

   ```bash
   npm install
   npx wrangler login
   ```

3. Deploy the Worker and Container:

   ```bash
   npm run deploy:cloudflare
   ```

4. Copy the Worker URL printed by Wrangler and paste it into **Engine & Cookies → Custom Backend API URL** on the Netlify site.

## Option 5: Netlify Drop (Drag & Drop `.zip`)

Drag and drop `savedoodle-netlify-drop.zip` onto [app.netlify.com/drop](https://app.netlify.com/drop). It contains the ready-to-serve static frontend (`index.html`, `styles.css`, `app.js`, `_redirects`), and you can connect any running `server.js` backend URL in **Engine & Cookies**.
