# Security Policy

## Supported Versions

| Version | Supported | Security Updates |
|---------|-----------|-----------------|
| 1.0.0   | ✅ yes     | Critical fixes only |

## Reporting Vulnerabilities

Please do not report security vulnerabilities via public GitHub issues.

Instead, email security findings to:
- security@example.com (replace with actual contact)

or create a private vulnerability report if using GitHub Enterprise.

## Security Best Practices

### Environment Configuration
- Never commit `.env` files to version control
- Rotate `SECRET_KEY` regularly
- Use strong, unique passwords for all accounts
- Configure `ALLOWED_ORIGINS` restrictively in production

### Rate Limiting
- Monitor rate limit exceeded responses
- Adjust limits based on traffic patterns
- IP addresses exceeding limits repeatedly should be investigated

### API Security
- All endpoints require proper authentication
- Admin-only endpoints require `require_admin` dependency
- Unauthenticated access to data endpoints is denied

### Data Handling
- No credentials stored in plaintext (bcrypt hashing)
- JWT tokens signed with SECRET_KEY
- Refresh tokens should be rotated on use

## Dependencies Security

Keep dependencies updated:
```bash
pip install --upgrade fastapi uvicorn sqlalchemy pydantic slowapi bcrypt
```

Check for known vulnerabilities:
```bash
pip-audit or safety check
```