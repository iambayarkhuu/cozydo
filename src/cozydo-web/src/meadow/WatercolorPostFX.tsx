import { forwardRef, useMemo } from 'react';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import { Effect, BlendFunction } from 'postprocessing';
import * as THREE from 'three';
import type { GraphicsQuality } from '../types';

// Single-pass Watercolor Post-Processing Shader:
// 1) Lightweight 4-quadrant Kuwahara painterly brush smoothing (enabled on 'high' tier)
// 2) Soft watercolor pigment-edge darkening where color washes meet
// 3) Subtle cold-press watercolor paper grain overlay
const watercolorPostFragment = /* glsl */ `
  uniform float uKuwaharaRadius;
  uniform float uPaperStrength;
  uniform float uPigmentEdge;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec2 texel = texelSize;
    vec3 painted = inputColor.rgb;

    if (uKuwaharaRadius > 0.5) {
      // Fast 4-quadrant Kuwahara filter (2x2 samples per quadrant = 16 taps total)
      vec3 mean[4];
      vec3 sq[4];
      for (int k = 0; k < 4; k++) {
        mean[k] = vec3(0.0);
        sq[k] = vec3(0.0);
      }

      vec2 offsets[4];
      offsets[0] = vec2(-1.0, -1.0);
      offsets[1] = vec2( 1.0, -1.0);
      offsets[2] = vec2(-1.0,  1.0);
      offsets[3] = vec2( 1.0,  1.0);

      for (int q = 0; q < 4; q++) {
        vec2 base = offsets[q] * texel * uKuwaharaRadius;
        vec3 c0 = texture2D(inputBuffer, uv).rgb;
        vec3 c1 = texture2D(inputBuffer, uv + vec2(base.x, 0.0)).rgb;
        vec3 c2 = texture2D(inputBuffer, uv + vec2(0.0, base.y)).rgb;
        vec3 c3 = texture2D(inputBuffer, uv + base).rgb;

        mean[q] = (c0 + c1 + c2 + c3) * 0.25;
        sq[q] = (c0 * c0 + c1 * c1 + c2 * c2 + c3 * c3) * 0.25;
      }

      float minVar = 1e6;
      for (int q = 0; q < 4; q++) {
        vec3 variance = abs(sq[q] - mean[q] * mean[q]);
        float v = variance.r + variance.g + variance.b;
        if (v < minVar) {
          minVar = v;
          painted = mean[q];
        }
      }
    }

    // Subtle watercolor pigment pooling along brush/silhouette boundaries
    vec3 rightCol = texture2D(inputBuffer, uv + vec2(texel.x * 1.4, 0.0)).rgb;
    vec3 upCol    = texture2D(inputBuffer, uv + vec2(0.0, texel.y * 1.4)).rgb;
    float edge = length(painted - rightCol) + length(painted - upCol);
    float pigment = smoothstep(0.08, 0.38, edge) * uPigmentEdge;
    painted = mix(painted, painted * vec3(0.76, 0.69, 0.78), pigment);

    // Cold-press watercolor paper tooth grain
    vec2 paperCoord = uv * resolution * 0.42;
    float grain = (hash12(floor(paperCoord)) - 0.5) * uPaperStrength;
    painted = clamp(painted + grain, 0.0, 1.0);

    outputColor = vec4(painted, inputColor.a);
  }
`;

class WatercolorPaperEffectImpl extends Effect {
  constructor({ kuwaharaRadius = 1.6, paperStrength = 0.022, pigmentEdge = 0.26 } = {}) {
    super('WatercolorPaperEffect', watercolorPostFragment, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, THREE.Uniform>([
        ['uKuwaharaRadius', new THREE.Uniform(kuwaharaRadius)],
        ['uPaperStrength', new THREE.Uniform(paperStrength)],
        ['uPigmentEdge', new THREE.Uniform(pigmentEdge)],
      ]),
    });
  }
}

const WatercolorPaperPass = forwardRef<
  Effect,
  { kuwaharaRadius: number; paperStrength: number; pigmentEdge: number }
>(function WatercolorPaperPass({ kuwaharaRadius, paperStrength, pigmentEdge }, ref) {
  const effect = useMemo(
    () => new WatercolorPaperEffectImpl({ kuwaharaRadius, paperStrength, pigmentEdge }),
    [kuwaharaRadius, paperStrength, pigmentEdge]
  );
  return <primitive ref={ref} object={effect} dispose={null} />;
});

interface WatercolorPostFXProps {
  quality: GraphicsQuality;
}

export function WatercolorPostFX({ quality }: WatercolorPostFXProps) {
  if (quality === 'eco') {
    return null;
  }

  const kuwaharaRadius = quality === 'high' ? 1.55 : 0.0;

  return (
    <EffectComposer multisampling={4}>
      <WatercolorPaperPass
        kuwaharaRadius={kuwaharaRadius}
        paperStrength={0.02}
        pigmentEdge={0.24}
      />
      <Bloom
        intensity={0.44}
        luminanceThreshold={0.82}
        luminanceSmoothing={0.26}
        mipmapBlur
      />
    </EffectComposer>
  );
}
