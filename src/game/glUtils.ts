import * as THREE from 'three';

let cachedSoftwareGl: boolean | null = null;

export class WebGLUnavailableError extends Error {
  public readonly reason: string;

  constructor(reason = 'Your browser could not initialize a 3D WebGL graphics context.') {
    super(reason);
    this.name = 'WebGLUnavailableError';
    this.reason = reason;
  }
}

function isSoftwareContext(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Mesa OffScreen/i.test(gpu);
  } catch {
    return false;
  }
}

export function detectSoftwareWebGL(): boolean {
  return cachedSoftwareGl ?? false;
}

/**
 * Releases a renderer and gives its WebGL context back to the browser. Call this
 * in every 3D teardown; a bare dispose() keeps the context alive until GC.
 */
export function disposeRenderer(renderer: THREE.WebGLRenderer): void {
  renderer.dispose();
  renderer.forceContextLoss();
}

export interface ConfiguredRendererResult {
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
  cleanup: () => void;
}

/**
 * Acquires a single WebGL context using progressive fallback tiers before instantiating
 * THREE.WebGLRenderer. Avoids throwaway probe contexts that exhaust limited GL driver pools
 * (especially on Firefox / macOS / iPadOS) and throws a typed WebGLUnavailableError instead
 * of crashing React when no WebGL driver is available.
 */
export function createConfiguredRenderer(
  container: HTMLElement,
  onContextLost?: () => void,
): ConfiguredRendererResult {
  const preferAntialias = cachedSoftwareGl !== true;

  const attempts: Array<WebGLContextAttributes | undefined> = [
    {
      antialias: preferAntialias,
      alpha: false,
      depth: true,
      stencil: true,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false,
    },
    {
      antialias: false,
      alpha: false,
      depth: true,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    },
    undefined,
  ];

  let canvas: HTMLCanvasElement | null = null;
  let gl: WebGL2RenderingContext | null = null;
  let usedAntialias = false;

  for (const attrs of attempts) {
    try {
      const candidate = document.createElement('canvas');
      const ctx = (
        attrs ? candidate.getContext('webgl2', attrs) : candidate.getContext('webgl2')
      ) as WebGL2RenderingContext | null;
      if (ctx && !ctx.isContextLost()) {
        canvas = candidate;
        gl = ctx;
        usedAntialias = Boolean(attrs?.antialias);
        break;
      }
    } catch {
      // Try next WebGL2 compatibility tier
    }
  }

  if (!gl || !canvas) {
    throw new WebGLUnavailableError(
      '3D graphics (WebGL 2) could not start in this browser. Enable Hardware Acceleration in browser settings or open the game in Chrome or Safari.',
    );
  }

  const isSoftwareGl = isSoftwareContext(gl);
  cachedSoftwareGl = isSoftwareGl;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      context: gl,
      antialias: usedAntialias && !isSoftwareGl,
      powerPreference: isSoftwareGl ? 'default' : 'high-performance',
    });
  } catch (err) {
    throw new WebGLUnavailableError(
      err instanceof Error ? err.message : 'Unable to initialize Three.js WebGL renderer.',
    );
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const handleContextLost = (event: Event) => {
    event.preventDefault();
    onContextLost?.();
  };
  canvas.addEventListener('webglcontextlost', handleContextLost, false);

  container.appendChild(renderer.domElement);

  return {
    renderer,
    isSoftwareGl,
    cleanup: () => {
      canvas.removeEventListener('webglcontextlost', handleContextLost, false);
    },
  };
}

export function scheduleSoftwareFrame(
  renderer: THREE.WebGLRenderer,
  cb: () => void,
): () => void {
  const gl = renderer.getContext() as WebGL2RenderingContext | null;
  let timerId: number | null = null;
  let cancelled = false;
  let sync: WebGLSync | null = null;

  const cleanupSync = () => {
    if (sync && gl && !gl.isContextLost()) {
      gl.deleteSync(sync);
    }
    sync = null;
  };

  if (!gl || typeof gl.fenceSync !== 'function') {
    timerId = window.setTimeout(() => {
      timerId = null;
      if (!cancelled) cb();
    }, 80);
  } else {
    sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      timerId = null;
      if (cancelled) {
        cleanupSync();
        return;
      }
      if (gl.isContextLost()) {
        sync = null;
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        timerId = window.setTimeout(poll, 5);
      } else {
        cleanupSync();
        timerId = window.setTimeout(() => {
          timerId = null;
          if (!cancelled) cb();
        }, 80);
      }
    };
    timerId = window.setTimeout(poll, 5);
  }

  return () => {
    cancelled = true;
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
    cleanupSync();
  };
}
