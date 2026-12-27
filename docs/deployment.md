# Deployment security configuration

## Local development

Copy `.env.example` to `.env` and keep:

```env
ENVIRONMENT=development
JWT_SECRET=
CORS_ORIGINS=
```

In development and test modes, a runtime-only JWT secret is generated when
`JWT_SECRET` is blank. When `CORS_ORIGINS` is blank, only the documented
localhost frontend origins are allowed. The generated signing secret changes
when the application restarts; set a local secret if you need stable tokens.

## Production and staging

Set a randomly generated JWT secret and explicitly list allowed frontend origins
as a JSON array:

```env
ENVIRONMENT=production
JWT_SECRET=<at-least-32-random-characters>
CORS_ORIGINS=["https://app.example.com","https://preview.example.com"]
```

Generate a secret locally with:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Production and staging startup fail when the signing secret or origin list is
missing, or when the secret is weak. CORS configuration rejects `*`, non-HTTP(S)
origins, URL paths, and (in production/staging) non-HTTPS and loopback origins.
Credentialed CORS uses only the validated origin list. Do not commit `.env` or
put deployment secrets in source control; configure them in the deployment
environment instead.
