export function playerProfilePath(region?: string | null, name?: string | null) {
  const slug = name?.trim().toLowerCase().replace(/\s+/g, '-');
  if (!region || !/^(eu|na|us)$/i.test(region) || !slug
    || slug === '.' || slug === '..' || /[%/\\]/.test(slug)) return;
  const area = region.toLowerCase() === 'eu' ? 'eu' : 'na';
  return `/player/${area}/${encodeURIComponent(slug)}`;
}
