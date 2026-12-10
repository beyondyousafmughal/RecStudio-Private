import fs from 'fs';
import path from 'path';
import https from 'https';

const OWNER = 'beyondyousafmughal';
const REPO = 'RecStudio';
const TOKEN = process.env.GH_TOKEN;

if (!TOKEN) {
  console.error('[ERROR] GH_TOKEN missing hai.');
  process.exit(1);
}

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const version = pkg.version;
const tagName = `v${version}`;
const note = process.env.RELEASE_NOTE || `Release ${tagName}`;
const releaseDir = path.resolve('release');

const filesToUpload = [
  'latest.yml',
  `RecStudio-Setup-${version}.exe.blockmap`,
  `RecStudio-Setup-${version}.exe`,
];

for (const file of filesToUpload) {
  const fullPath = path.join(releaseDir, file);
  if (!fs.existsSync(fullPath)) {
    console.error(`[ERROR] Build file nahi mili: ${fullPath}`);
    process.exit(1);
  }
}

function ghJson(method, apiPath, bodyObj = null) {
  return new Promise((resolve, reject) => {
    const payload = bodyObj ? JSON.stringify(bodyObj) : null;
    const req = https.request(
      {
        hostname: 'api.github.com',
        path: apiPath,
        method,
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'RecStudio-Uploader',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(payload
            ? {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(payload),
              }
            : {}),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          let data = null;
          try {
            data = raw ? JSON.parse(raw) : null;
          } catch {
            data = raw;
          }
          resolve({ status: res.statusCode, data });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function uploadAsset(uploadUrlBase, filePath) {
  return new Promise((resolve, reject) => {
    const fileName = path.basename(filePath);
    const totalSize = fs.statSync(filePath).size;
    const url = new URL(`${uploadUrlBase}?name=${encodeURIComponent(fileName)}`);

    const req = https.request(
      {
        hostname: url.hostname,
        path: url.pathname + url.search,
        method: 'POST',
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'RecStudio-Uploader',
          'Content-Type': 'application/octet-stream',
          'Content-Length': totalSize,
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          process.stdout.write('\n');
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve();
          } else {
            reject(new Error(`Upload failed (${res.statusCode}): ${raw}`));
          }
        });
      }
    );

    req.on('error', reject);

    let uploaded = 0;
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => {
      uploaded += chunk.length;
      const pct = Math.min(100, Math.round((uploaded / totalSize) * 100));
      process.stdout.write(`\r    Uploading ${fileName}: ${pct}%`);
    });
    stream.on('error', reject);
    stream.pipe(req);
  });
}

async function main() {
  // 1. Check agar repo bilkul empty hai to README create karein
  const commits = await ghJson('GET', `/repos/${OWNER}/${REPO}/commits?per_page=1`);
  if (commits.status === 409) {
    console.log('[INFO] Public repo empty hai, initial README.md create ho raha hai...');
    await ghJson('PUT', `/repos/${OWNER}/${REPO}/contents/README.md`, {
      message: 'Initialize repository for RecStudio releases',
      content: Buffer.from('# Rec Studio\n\nOfficial Windows releases & auto-updates.\n').toString('base64'),
    });
  }

  // 2. Same version/tag ki purani published release aur duplicate drafts clean karein
  const deletedIds = new Set();

  const byTag = await ghJson('GET', `/repos/${OWNER}/${REPO}/releases/tags/${encodeURIComponent(tagName)}`);
  if (byTag.status === 200 && byTag.data?.id) {
    console.log(`[INFO] Purani published release ${tagName} delete ho rahi hai (ID: ${byTag.data.id})...`);
    await ghJson('DELETE', `/repos/${OWNER}/${REPO}/releases/${byTag.data.id}`);
    deletedIds.add(byTag.data.id);
  }

  const existing = await ghJson('GET', `/repos/${OWNER}/${REPO}/releases?per_page=30`);
  if (existing.status === 200 && Array.isArray(existing.data)) {
    for (const rel of existing.data) {
      if (
        !deletedIds.has(rel.id) &&
        (rel.tag_name === tagName || rel.name === version || rel.name === `Rec Studio ${tagName}`)
      ) {
        console.log(`[INFO] Purani duplicate release/draft delete ho rahi hai (ID: ${rel.id})...`);
        await ghJson('DELETE', `/repos/${OWNER}/${REPO}/releases/${rel.id}`);
        deletedIds.add(rel.id);
      }
    }
  }

  // 3. Agar purana git tag reh gaya ho to usay bhi clean karein
  await ghJson('DELETE', `/repos/${OWNER}/${REPO}/git/refs/tags/${encodeURIComponent(tagName)}`);

  // 4. EK hi fresh draft release banayein
  console.log(`[INFO] Single release create ho rahi hai: ${tagName}...`);
  const created = await ghJson('POST', `/repos/${OWNER}/${REPO}/releases`, {
    tag_name: tagName,
    name: `Rec Studio ${tagName}`,
    body: note,
    draft: true,
    prerelease: false,
  });

  if (created.status < 200 || created.status >= 300) {
    throw new Error(`Release create fail (${created.status}): ${JSON.stringify(created.data)}`);
  }

  const releaseId = created.data.id;
  const uploadUrlBase = created.data.upload_url.replace(/\{.*$/, '');

  // 5. Teeno files sequential upload karein (zero split drafts)
  for (const file of filesToUpload) {
    await uploadAsset(uploadUrlBase, path.join(releaseDir, file));
  }

  // 6. Release ko seedha live publish karein
  console.log(`[INFO] ${tagName} live publish ho rahi hai...`);
  const published = await ghJson('PATCH', `/repos/${OWNER}/${REPO}/releases/${releaseId}`, {
    draft: false,
    make_latest: 'true',
  });

  if (published.status < 200 || published.status >= 300) {
    throw new Error(`Publish fail (${published.status}): ${JSON.stringify(published.data)}`);
  }

  console.log(`[OK] Live Release URL: ${published.data.html_url}`);
}

main().catch((err) => {
  console.error('\n[ERROR]', err.message);
  process.exit(1);
});