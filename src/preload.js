// Track the same images the renderers use, including detached canvas sprites.
const GVAssets = (() => {
  const images = [];
  const bootErrors = [];
  let ready = false;

  function createImage() {
    const image = new Image();
    images.push(image);
    return image;
  }

  function recordError(event) {
    if (event.target instanceof HTMLScriptElement) bootErrors.push(event.target.src);
    else if (event instanceof ErrorEvent) bootErrors.push(event.message);
  }
  window.addEventListener('error', recordError, true);

  async function waitForImage(image) {
    if (!image.complete) {
      await new Promise((resolve, reject) => {
        image.addEventListener('load', resolve, {once:true});
        image.addEventListener('error', reject, {once:true});
      });
    }
    if (!image.naturalWidth) throw new Error('图片加载失败');
    if (image.decode) await image.decode();
  }

  async function waitForFont(family) {
    const faces = await document.fonts.load('12px "' + family + '"');
    if (!faces.length) throw new Error(family);
  }

  async function prepare() {
    if(typeof GVTelemetry!=='undefined')GVTelemetry.record('load_started',{});
    const label = document.getElementById('loading-status');
    const bar = document.getElementById('loading-progress');
    const retry = document.getElementById('loading-retry');
    try {
      for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {
        if (!link.sheet) bootErrors.push(link.href);
      }
      if (bootErrors.length) throw new Error(bootErrors[0]);
      const jobs = new Map();
      for (const image of [...images, ...document.images]) {
        if (!jobs.has(image.src)) jobs.set(image.src, waitForImage(image));
      }
      for (const family of ['Fusion Pixel', 'Fusion Pixel Numeric']) {
        jobs.set(family, waitForFont(family));
      }
      let completed = 0;
      bar.max = jobs.size;
      function progress() {
        bar.value = completed;
        label.textContent = '正在加载资源　' + completed + ' / ' + jobs.size;
      }
      progress();
      const failures = [];
      await Promise.all(Array.from(jobs, async ([name, job]) => {
        try {
          await job;
          completed++;
          progress();
        } catch {
          failures.push(name);
        }
      }));
      if (failures.length || bootErrors.length) throw new Error(failures[0] || bootErrors[0]);
      window.removeEventListener('error', recordError, true);
      ready = true;
      showTitleScreen();
      if(typeof GVTelemetry!=='undefined')GVTelemetry.record('load_ready',{});
    } catch (error) {
      ready = false;
      if(typeof GVTelemetry!=='undefined')GVTelemetry.record('load_failed',{component:'assets',resource:/\.(?:png|webp|js|css|woff2?)(?:[?#]|$)/i.test(error.message)?error.message.split(/[?#]/)[0].split('/').pop().slice(0,100):'unknown'});
      const file = error.message.split('/').pop();
      label.textContent = '加载失败，请重新加载。' + (file ? '　' + decodeURI(file) : '');
      retry.hidden = false;
    }
  }

  document.addEventListener('DOMContentLoaded', prepare, {once:true});
  return {createImage, get ready() { return ready; }};
})();
