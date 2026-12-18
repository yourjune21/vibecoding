# 업무분장 스튜디오 v1.0.0

Cloudflare Workers + D1. No runtime CDN dependencies.

## Deploy

1. Install Node.js and authenticate Wrangler (`npx wrangler login`).
2. Verify the D1 database ID in `wrangler.toml` belongs to the target account.
3. Initialize the database: `npx wrangler d1 execute duty-studio-db --remote --file=schema.sql`.
4. Build with `node build.mjs`.
5. Deploy using `npx wrangler deploy`.

The root account is created by the schema. Retrieve the one-time setup code securely via the D1 console (the invite column of the root record); set a unique password of at least 10 characters. Never commit passwords or the contents of the D1 database.

The sample mode uses fictitious names and stays in the browser. Real schools require a school code and one-time setup code. Backups and survey-link exports contain personal information and should be handled securely.

## Project layout

- index.html: responsive interface and print styles
- app.js: settings, workbook handling, assignments, survey, publication and exports
- server.mjs: Cloudflare Worker and D1 API
- build.mjs: creates the deployable worker.mjs and local preview.html
- schema.sql: D1 initialization
- wrangler.toml: deployment configuration

The automated assignment generates drafts using scarce-candidate-first allocation followed by bounded single-transfer improvements. It does not guarantee a globally optimal solution. Review recommendations and warnings before finalizing.
