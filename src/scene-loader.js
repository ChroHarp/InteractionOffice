/**
 * Loads pre-baked HD-2D office splats and metadata into Ink Studio world objects.
 */

const hdCache = new Map();

function buildWorld(meta, buffer) {
  const data = new Float32Array(buffer);
  if (data.length < meta.count * 16) {
    throw new Error('Splat 資料長度與中繼資料不符');
  }
  return {
    data,
    count: meta.count,
    pal: meta.pal,
    seed: meta.seed,
    cam: meta.cam,
    detail: meta.detail,
    dither: meta.dither,
    radius: meta.radius,
    moving: meta.moving || []
  };
}

export async function loadOfficeScene() {
  const [metaRes, binRes, catsRes, projRes] = await Promise.all([
    fetch('./assets/office.meta.json'),
    fetch('./assets/office.splats.bin'),
    fetch('./data/categories.json'),
    fetch('./data/projects.json')
  ]);

  if (!metaRes.ok || !binRes.ok || !catsRes.ok || !projRes.ok) {
    throw new Error('無法載入辦公室場景或專案資料檔案');
  }

  const [meta, buffer, categories, projects] = await Promise.all([
    metaRes.json(),
    binRes.arrayBuffer(),
    catsRes.json(),
    projRes.json()
  ]);

  const world = buildWorld(meta, buffer);
  return { world, meta, categories, projects };
}

export function loadHdObjectScene(categoryId) {
  if (hdCache.has(categoryId)) {
    return hdCache.get(categoryId);
  }

  const promise = (async () => {
    const [metaRes, binRes] = await Promise.all([
      fetch(`./assets/hd/${categoryId}.meta.json`),
      fetch(`./assets/hd/${categoryId}.splats.bin`)
    ]);

    if (!metaRes.ok || !binRes.ok) {
      throw new Error(`無法載入高精細物件模型: ${categoryId}`);
    }

    const [meta, buffer] = await Promise.all([metaRes.json(), binRes.arrayBuffer()]);
    const data = new Float32Array(buffer);
    if (data.length < meta.count * 16) {
      throw new Error(`高精細模型資料長度不符: ${categoryId}`);
    }
    return { data, count: meta.count, meta };
  })().catch(err => {
    hdCache.delete(categoryId);
    throw err;
  });

  hdCache.set(categoryId, promise);
  return promise;
}
