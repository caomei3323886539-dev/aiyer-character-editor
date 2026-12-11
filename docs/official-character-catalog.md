# Official Character Catalog (integration)
Android: 角色 → 官方图鉴. Web: 角色 → 官方图鉴.
The view consumes the existing unauthenticated catalog API. It projects only
public presentation fields, uses text-only rendering, and verifies PNG bytes
against the revision manifest. It does not write archives, ownership, stage
progress, or any release state. Image URLs correspond to hosted/bundled
canonical official assets; a present and untampered asset is required for display.
Production catalog rows and canonical art still require the existing approved
release pipeline. No new issuer, keys, test fixture, or official assets are
shipped in this integration change.
