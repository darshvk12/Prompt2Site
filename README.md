# Prompt2Site

Describe a website, watch it get built, click anything to change it, and publish it with a link.

- `client/`: React, Vite, Tailwind and three.js
- `server/`: Express, Prisma, Postgres, better-auth, Stripe and Groq

## Run it locally

You need Node 20 or newer and a Postgres database.

```bash
cd server
cp .env.example .env    # then fill it in
npm install
npx prisma generate
npx prisma migrate deploy
npm run server          # http://localhost:3000
```

```bash
cd client
npm install
npm run dev             # http://localhost:5173
```

## Deploy on Render

Deploy the client and the server together: they share routes that changed at the same time.

**Server (web service, root directory `server`)**

- Build: `npm install && npm run build`
- Start: `npm start`
- Environment: everything in `server/.env.example`, with `NODE_ENV=production`, `BETTER_AUTH_URL` set to the server's address and `TRUSTED_ORIGINS` set to the client's address

**Client (static site, root directory `client`)**

- Build: `npm install && npm run build`
- Publish directory: `dist`
- Environment: `VITE_BASEURL` set to the server's address
- Redirects/Rewrites: add a **Rewrite** from `/*` to `/index.html`. Without it, opening a project or shared link directly gives a 404.

**Stripe:** send `checkout.session.completed` to the server's webhook address and set `STRIPE_WEBHOOK_SECRET`.

### If sign-in does not stick in Safari or Brave

Those browsers block cookies between two different `onrender.com` sites. Either put both on subdomains of one domain you own, or leave `VITE_BASEURL` empty and add rewrites from `/api/*` and `/site/*` to the server above the `/*` rule. In the second case set `BETTER_AUTH_URL` to the client's address.

## Choosing the AI model

`AI_MODELS` is a comma-separated list tried in order, so a retired or overloaded model does not stop builds. `AI_MAX_TOKENS` caps the length of one reply; longer pages are continued automatically.
