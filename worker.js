const REPLACEMENTS = [
  // === Mojang ===
  { regex: /launchermeta\.mojang\.com/g, replacement: 'bmclapi2.bangbang93.com' },
  { regex: /piston-meta\.mojang\.com/g, replacement: 'bmclapi2.bangbang93.com' },
  { regex: /piston-data\.mojang\.com/g, replacement: 'bmclapi2.bangbang93.com' },
  { regex: /launcher\.mojang\.com/g, replacement: 'bmclapi2.bangbang93.com' },
  { regex: /resources\.download\.minecraft\.net/g, replacement: 'bmclapi2.bangbang93.com/assets' },
  { regex: /libraries\.minecraft\.net/g, replacement: 'bmclapi2.bangbang93.com/maven' },
  
  // === Fabric ===
  { regex: /meta\.fabricmc\.net/g, replacement: 'bmclapi2.bangbang93.com/fabric-meta' },
  { regex: /maven\.fabricmc\.net/g, replacement: 'bmclapi2.bangbang93.com/maven' },
  
  // === Forge ===
  { regex: /maven\.minecraftforge\.net/g, replacement: 'bmclapi2.bangbang93.com/maven' },
  { regex: /files\.minecraftforge\.net\/maven/g, replacement: 'bmclapi2.bangbang93.com/maven' },
  
  // === Liteloader ===
  { regex: /dl\.liteloader\.com\/versions\/versions\.json/g, replacement: 'bmclapi2.bangbang93.com/maven/com/mumfrey/liteloader/versions.json' },
  { regex: /dl\.liteloader\.com\/versions/g, replacement: 'bmclapi2.bangbang93.com/maven' },
  
  // === Neoforge ===
  { regex: /maven\.neoforged\.net\/releases/g, replacement: 'bmclapi2.bangbang93.com/maven' },
  
  // === Quilt ===
  { regex: /maven\.quiltmc\.org\/repository\/release/g, replacement: 'bmclapi2.bangbang93.com/maven' },
  { regex: /meta\.quiltmc\.org/g, replacement: 'bmclapi2.bangbang93.com/quilt-meta' }
];

const INTERMEDIARY_UID = 'net.fabricmc.intermediary';
const INTERMEDIARY_FALLBACK_VERSION = '0.0.0';
// Intermediary mappings are not published when the version starts with two
// ASCII digits whose numeric value is 26 or greater (including 26w* snapshots).
const INTERMEDIARY_FALLBACK_VERSION_PATTERN = /^\d{2}/;
const INTERMEDIARY_FALLBACK_MIN_MAJOR = 26;

function needsIntermediaryFallback(version) {
  return INTERMEDIARY_FALLBACK_VERSION_PATTERN.test(version)
    && Number(version.slice(0, 2)) >= INTERMEDIARY_FALLBACK_MIN_MAJOR;
}

function rewriteIntermediaryCoordinate(name) {
  if (typeof name !== 'string') return name;

  const extensionIndex = name.indexOf('@');
  const coordinate = extensionIndex === -1 ? name : name.slice(0, extensionIndex);
  const extension = extensionIndex === -1 ? '' : name.slice(extensionIndex);
  const parts = coordinate.split(':');

  if (parts.length < 3 || parts[0] !== 'net.fabricmc' || parts[1] !== 'intermediary') {
    return name;
  }
  if (!needsIntermediaryFallback(parts[2])) return name;

  parts[2] = INTERMEDIARY_FALLBACK_VERSION;
  return parts.join(':') + extension;
}

function rewriteMetadata(body) {
  try {
    const json = JSON.parse(body);
    if (json === null || typeof json !== 'object') return body;
    let modified = false;

    if (Array.isArray(json.versions)) {
      for (const v of json.versions) {
        if ('sha256' in v) { delete v.sha256; modified = true; }
        if ('sha1' in v)   { delete v.sha1;   modified = true; }
      }
    }

    if (Array.isArray(json.packages)) {
      for (const p of json.packages) {
        if ('sha256' in p) { delete p.sha256; modified = true; }
        if ('sha1' in p)   { delete p.sha1;   modified = true; }
      }
    }

    if (json.uid === INTERMEDIARY_UID && Array.isArray(json.libraries)) {
      for (const library of json.libraries) {
        if (library === null || typeof library !== 'object') continue;
        const name = rewriteIntermediaryCoordinate(library.name);
        if (name !== library.name) {
          library.name = name;
          modified = true;
        }
      }
    }

    return modified ? JSON.stringify(json) : body;
  } catch {
    return body;
  }
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    let pathname = url.pathname;
    if (!pathname.startsWith('/')) pathname = '/' + pathname;

    const upstream = 'https://meta.prismlauncher.org/v1/' + pathname;
    const response = await fetch(upstream, { cf: { cacheTtl: 86400 } });

    const contentType = response.headers.get('content-type') || '';
    if (!response.ok || (!contentType.includes('json') && !contentType.includes('text'))) {
      return response;
    }

    let body = await response.text();

    for (const { regex, replacement } of REPLACEMENTS) {
      body = body.replace(regex, replacement);
    }

    body = rewriteMetadata(body);

    const headers = new Headers(response.headers);
    headers.set('Access-Control-Allow-Origin', '*');
    headers.set('Content-Type', 'application/json; charset=utf-8');

    return new Response(body, { status: response.status, headers });
  }
};
