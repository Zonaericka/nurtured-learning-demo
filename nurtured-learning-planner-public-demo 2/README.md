# Nurtured Learning Planner — Public Interactive Demo

This repository contains only the public demonstration of Nurtured Learning Planner. It opens directly on **Today**, requires no account or sign-in, and uses fictional sample information.

## Privacy and isolation

- No Supabase client, authentication system, access-code service, serverless function, administrative route, or planner API is included.
- Demo changes are saved only in the current browser under keys beginning with `nurtured-demo-v1-`.
- **Reset Demo** removes only those demo keys and restores the original fictional sample.
- The production planner, customer accounts, and remote data are never read or modified.
- The demo includes no service worker, installable PWA manifest, or background synchronization.
- Search engines are instructed not to index, archive, or quote the demo.

## Local development

Requires Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

## Verification and production build

```sh
npm run release:check
```

The static production output is written to `dist/`.

## Publish with GitHub and Netlify

1. Extract this ZIP and upload all its contents to a new GitHub repository.
2. In Netlify, choose **Add new site → Import an existing project** and connect that repository.
3. Netlify reads `netlify.toml` automatically and uses:
   - Build command: `npm run build`
   - Publish directory: `dist`
   - Node.js: `22.12.0`
4. No environment variables, secrets, Supabase credentials, or functions are required.

## Fictional sample content

The demo includes Taylor and two fictional children, Avery and Riley, with sample subjects and five sample lessons. All visible labels identify the experience as an interactive demo using sample data.

The Etsy call to action opens `https://studioakcire.etsy.com/` in a separate browser context with safe link attributes.
