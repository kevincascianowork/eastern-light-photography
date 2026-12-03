# Eastern Light Photography

Cloudflare Workers deployment. Run `npm run build` to produce `dist`. The custom form posts to `/api/inquiry`, which creates a row in Notion using `NOTION_TOKEN` (Cloudflare secret) and the configured `NOTION_DATA_SOURCE_ID`. Until that secret is configured, the public Notion embed remains visible. Never commit the token. Verify a real test submission after activation.
