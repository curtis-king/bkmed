const buildOrigins = () => {
  const origins = new Set();

  const add = (url) => {
    if (!url) return;
    const cleaned = url.trim().replace(/\/+$/, '');
    if (!cleaned) return;
    origins.add(cleaned);
    try {
      const parsed = new URL(cleaned);
      if (parsed.hostname.startsWith('www.')) {
        origins.add(cleaned.replace(/\/\/www\./, '//'));
      } else if (parsed.hostname) {
        origins.add(`${parsed.protocol}//www.${parsed.hostname}${parsed.port ? `:${parsed.port}` : ''}${parsed.pathname}`.replace(/\/+$/, ''));
      }
    } catch (err) {
      // ignore invalid URL, keep as-is
    }
  };

  if (process.env.CORS_ORIGINS) {
    process.env.CORS_ORIGINS.split(',').forEach(add);
  }
  if (process.env.FRONTEND_URL) {
    add(process.env.FRONTEND_URL);
  }

  // Origines de production MedConnect toujours autorisées (fallback sûr)
  [
    'https://medconnectcongo.com',
    'https://www.medconnectcongo.com',
  ].forEach(add);

  if (process.env.NODE_ENV !== 'production') {
    ['http://localhost:3000', 'http://localhost:5173', 'http://localhost:8080', 'http://localhost:5000', 'http://127.0.0.1:3000', 'http://127.0.0.1:5173'].forEach(add);
  }

  return Array.from(origins);
};

const allowedOrigins = buildOrigins();

const isOriginAllowed = (origin) => {
  if (!origin) return true;
  return allowedOrigins.includes(origin);
};

module.exports = { allowedOrigins, isOriginAllowed };
