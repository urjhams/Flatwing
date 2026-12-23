# Flatwing answers site (checkpoint 0, throwaway)

Run locally, in this folder:

    cp -R ../../../agentic-web/skills/agentify-website/runtime public/runtime
    npm install
    npx wrangler d1 execute answers-spike --local --file schema.sql -y
    npx wrangler pages dev --port 8791        # then: ./check.sh http://127.0.0.1:8791

Deployed on 23 December 2026 as Pages project `answers-spike` with D1 database `answers-spike`
(the id in wrangler.jsonc), from Quân's wrangler login:

    npx wrangler d1 execute answers-spike --remote --file schema.sql -y
    npx wrangler pages deploy --project-name answers-spike --branch main

Open: no limit per address, and the API takes cards from any origin (PARKED.md).
