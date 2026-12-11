import * as THREE from 'three';

// Shared low golden-sunrise direction (just right of the distant cottage ridge)
export const SUN_DIRECTION = new THREE.Vector3(0.22, 0.16, -0.96).normalize();
export const HAZE_COLOR = new THREE.Color('#f4c89a');

export interface WatercolorMaterialOptions {
  color?: THREE.ColorRepresentation;
  shadowTint?: THREE.ColorRepresentation;
  highlightTint?: THREE.ColorRepresentation;
  rimStrength?: number;
  granulation?: number;
  vertexColors?: boolean;
  map?: THREE.Texture | null;
  fogNear?: number;
  fogFar?: number;
  side?: THREE.Side;
}

const watercolorVertex = /* glsl */ `
  #ifdef USE_COLOR
    varying vec3 vVertexColor;
  #endif
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  varying float vFogDepth;

  #include <skinning_pars_vertex>

  void main() {
    vUv = uv;
    #ifdef USE_COLOR
      vVertexColor = color;
    #endif

    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>

    #include <begin_vertex>
    #include <skinning_vertex>

    #ifdef USE_INSTANCING
      vec4 worldPosition = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
      mat3 normalMat = mat3(modelMatrix) * mat3(instanceMatrix);
    #else
      vec4 worldPosition = modelMatrix * vec4(transformed, 1.0);
      mat3 normalMat = mat3(modelMatrix);
    #endif

    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(normalMat * objectNormal);

    vec4 mvPosition = viewMatrix * worldPosition;
    vFogDepth = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const watercolorFragment = /* glsl */ `
  uniform vec3 uBaseColor;
  uniform vec3 uShadowTint;
  uniform vec3 uHighlightTint;
  uniform vec3 uSunDir;
  uniform vec3 uHazeColor;
  uniform float uRimStrength;
  uniform float uGranulation;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform bool uHasMap;
  uniform sampler2D uMap;

  #ifdef USE_COLOR
    varying vec3 vVertexColor;
  #endif
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  varying float vFogDepth;

  // Soft procedural watercolor wash granulation so surfaces feel brush-painted, never plastic
  float washNoise(vec3 p) {
    float n1 = sin(p.x * 1.9 + p.z * 1.7 + p.y * 1.3);
    float n2 = cos(p.x * 4.3 - p.z * 3.8 + p.y * 2.7) * 0.5;
    float n3 = sin(p.x * 9.1 + p.y * 7.4 - p.z * 8.3) * 0.25;
    return (n1 + n2 + n3) * 0.28;
  }

  void main() {
    vec3 albedo = uBaseColor;
    #ifdef USE_COLOR
      albedo *= vVertexColor;
    #endif
    if (uHasMap) {
      vec4 texel = texture2D(uMap, vUv);
      if (texel.a < 0.35) discard;
      albedo *= texel.rgb;
    }

    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Perturb lighting threshold slightly with brush wash noise for soft hand-painted band edges
    float grain = washNoise(vWorldPos * 0.85) * uGranulation;
    float ndl = dot(N, uSunDir) + grain * 0.22;

    // 3-band watercolor artist ramp: periwinkle-violet shadows -> rich mid -> warm golden highlight
    float shadowBand = smoothstep(-0.28, 0.16, ndl);
    float sunBand = smoothstep(0.32, 0.72, ndl);

    vec3 shadedShadow = mix(albedo * 0.54, uShadowTint * (0.45 + albedo * 0.55), 0.46);
    vec3 shadedMid = albedo * (0.96 + grain * 0.09);
    vec3 shadedLit = mix(shadedMid * 1.08, uHighlightTint, 0.26);

    vec3 color = mix(shadedShadow, shadedMid, shadowBand);
    color = mix(color, shadedLit, sunBand);

    // Backlit golden sunrise Fresnel rim glow
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.5);
    float sunBacklight = smoothstep(-0.35, 0.85, dot(-V, uSunDir) * 0.6 + N.y * 0.5);
    color += vec3(1.0, 0.80, 0.44) * fresnel * sunBacklight * uRimStrength;

    // Warm morning valley aerial perspective
    float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
    color = mix(color, uHazeColor, fogFactor * 0.88);

    gl_FragColor = vec4(color, 1.0);
  }
`;

export function createWatercolorMaterial(opts: WatercolorMaterialOptions = {}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uBaseColor: { value: new THREE.Color(opts.color ?? '#ffffff') },
      uShadowTint: { value: new THREE.Color(opts.shadowTint ?? '#635888') },
      uHighlightTint: { value: new THREE.Color(opts.highlightTint ?? '#ffe0a3') },
      uSunDir: { value: SUN_DIRECTION.clone() },
      uHazeColor: { value: HAZE_COLOR.clone() },
      uRimStrength: { value: opts.rimStrength ?? 0.34 },
      uGranulation: { value: opts.granulation ?? 0.55 },
      uFogNear: { value: opts.fogNear ?? 34 },
      uFogFar: { value: opts.fogFar ?? 118 },
      uHasMap: { value: Boolean(opts.map) },
      uMap: { value: opts.map ?? null },
    },
    vertexShader: watercolorVertex,
    fragmentShader: watercolorFragment,
    vertexColors: opts.vertexColors ?? false,
    side: opts.side ?? THREE.FrontSide,
  });
  return mat;
}

/**
 * Converts standard glTF / mesh materials on an imported .glb scene into CozyDo's
 * Watercolor Toon Shader while preserving albedo textures and skeletal skinning.
 */
export function applyWatercolorToObject3D(root: THREE.Object3D, rimStrength = 0.42): void {
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const oldMat = Array.isArray(child.material) ? child.material[0] : child.material;
    if (!oldMat || oldMat.userData?.isWatercolor) return;

    let baseColor: THREE.ColorRepresentation = '#ffffff';
    let map: THREE.Texture | null = null;

    if ('color' in oldMat && oldMat.color instanceof THREE.Color) {
      baseColor = oldMat.color.clone();
    }
    if ('map' in oldMat && oldMat.map instanceof THREE.Texture) {
      map = oldMat.map;
    }

    const wc = createWatercolorMaterial({
      color: baseColor,
      map,
      rimStrength,
      vertexColors: Boolean(child.geometry?.attributes?.color),
    });
    wc.userData = { isWatercolor: true };
    child.material = wc;
  });
}
