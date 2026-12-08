import * as THREE from 'three';

/**
 * Custom GLSL Earth Shader (v3.0):
 * - Day side: NASA 2K satellite texture + derivative tangent-space normal relief + ocean specular glint
 * - Cloud shadows: Soft projected shadows from the rotating cloud layer
 * - Terminator: Warm amber-crimson twilight scattering band
 * - Night side: NASA Black Marble continental city lights
 * - Real-time Solar Eclipse Umbra/Penumbra shadow cast by the Moon
 */
export function createEarthDayNightMaterial(
  dayMap: THREE.Texture,
  nightMap: THREE.Texture,
  specMap: THREE.Texture,
  normalMap: THREE.Texture,
  cloudMap: THREE.Texture
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDayMap: { value: dayMap },
      uNightMap: { value: nightMap },
      uSpecMap: { value: specMap },
      uNormalMap: { value: normalMap },
      uCloudMap: { value: cloudMap },
      uSunPosition: { value: new THREE.Vector3(0, 1.2, 0) },
      uMoonPosition: { value: new THREE.Vector3(100, 100, 100) },
      uMoonRadius: { value: 0.32 },
      uUseSpecMap: { value: 0.0 },
      uUseNormalMap: { value: 0.0 },
      uUseCloudShadow: { value: 0.0 },
      uCloudOffset: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPosition;

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDayMap;
      uniform sampler2D uNightMap;
      uniform sampler2D uSpecMap;
      uniform sampler2D uNormalMap;
      uniform sampler2D uCloudMap;
      uniform vec3 uSunPosition;
      uniform vec3 uMoonPosition;
      uniform float uMoonRadius;
      uniform float uUseSpecMap;
      uniform float uUseNormalMap;
      uniform float uUseCloudShadow;
      uniform float uCloudOffset;

      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPosition;

      vec3 perturbNormal(vec3 N, vec3 pos, vec2 uv) {
        vec3 mapN = texture2D(uNormalMap, uv).xyz * 2.0 - 1.0;
        mapN.xy *= 0.85;
        vec3 dp1 = dFdx(pos);
        vec3 dp2 = dFdy(pos);
        vec2 duv1 = dFdx(uv);
        vec2 duv2 = dFdy(uv);
        vec3 dp2perp = cross(dp2, N);
        vec3 dp1perp = cross(N, dp1);
        vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;
        vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;
        float invmax = inversesqrt(max(dot(T, T), dot(B, B)) + 1e-6);
        mat3 TBN = mat3(T * invmax, B * invmax, N);
        return normalize(TBN * mapN);
      }

      void main() {
        vec3 geoN = normalize(vWorldNormal);
        vec3 N = uUseNormalMap > 0.5 ? perturbNormal(geoN, vWorldPosition, vUv) : geoN;
        vec3 L = normalize(uSunPosition - vWorldPosition);
        vec3 V = normalize(cameraPosition - vWorldPosition);

        float geoNdotL = dot(geoN, L);
        float ndotl = dot(N, L);
        float dayFactor = smoothstep(-0.10, 0.22, geoNdotL);
        float nightFactor = 1.0 - smoothstep(-0.20, 0.05, geoNdotL);
        float twilight = exp(-pow(geoNdotL * 7.8, 2.0)) * 0.48;

        vec3 dayTex = texture2D(uDayMap, vUv).rgb;
        vec3 nightTex = texture2D(uNightMap, vUv).rgb;
        float oceanMask = mix(0.25, texture2D(uSpecMap, vUv).r, uUseSpecMap);

        // Soft cloud shadow projected slightly offset along sun direction
        float cloudShadow = 1.0;
        if (uUseCloudShadow > 0.5 && dayFactor > 0.01) {
          vec2 cUv = vec2(fract(vUv.x + uCloudOffset + 0.0028), vUv.y);
          float cAlpha = texture2D(uCloudMap, cUv).a;
          cloudShadow = 1.0 - cAlpha * 0.28;
        }

        // Solar Eclipse shadow projection from Moon onto Earth
        vec3 toSun = uSunPosition - vWorldPosition;
        float distToSun = length(toSun);
        vec3 toMoon = uMoonPosition - vWorldPosition;
        float proj = dot(toMoon, L);
        float eclipseShadow = 1.0;
        if (proj > 0.0 && proj < distToSun) {
          vec3 perp = toMoon - L * proj;
          float distToAxis = length(perp);
          float umbra = smoothstep(uMoonRadius * 0.45, uMoonRadius * 1.35, distToAxis);
          eclipseShadow = mix(0.14, 1.0, umbra);
        }

        // Diffuse + ocean specular reflection
        float diff = max(ndotl, 0.0) * eclipseShadow * cloudShadow;
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(geoN, H), 0.0), 42.0) * oceanMask * dayFactor * eclipseShadow * cloudShadow * 0.85;

        // Subtle atmospheric horizon tint on day side
        float fresnel = pow(clamp(1.0 - max(dot(geoN, V), 0.0), 0.0, 1.0), 3.2);
        vec3 scatterRim = vec3(0.28, 0.62, 1.0) * fresnel * dayFactor * 0.28;

        vec3 dayColor = dayTex * (0.04 + diff * 1.28) + vec3(0.65, 0.86, 1.0) * spec + scatterRim;
        vec3 twilightColor = vec3(0.98, 0.36, 0.14) * twilight * eclipseShadow * (0.45 + 0.55 * (1.0 - oceanMask));
        vec3 nightColor = dayTex * 0.032 + nightTex * vec3(1.0, 0.82, 0.50) * nightFactor * 1.45;

        vec3 finalColor = mix(nightColor, dayColor, dayFactor) + twilightColor;
        gl_FragColor = vec4(finalColor, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Custom GLSL Rayleigh Atmospheric Scattering Halo around Earth
 */
export function createEarthAtmosphereMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunPosition: { value: new THREE.Vector3(0, 1.2, 0) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPosition.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunPosition;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunPosition - vWorldPos);

        float ndotl = dot(N, L);
        float rim = pow(clamp(1.0 - max(dot(N, V), 0.0), 0.0, 1.0), 3.2);
        float sunSide = smoothstep(-0.32, 0.52, ndotl);
        float sunsetBand = exp(-pow(ndotl * 5.2, 2.0)) * 0.45;

        vec3 dayGlow = vec3(0.24, 0.68, 1.0);
        vec3 sunsetGlow = vec3(1.0, 0.44, 0.18);
        vec3 nightGlow = vec3(0.06, 0.18, 0.52);
        vec3 col = mix(nightGlow, dayGlow, sunSide) + sunsetGlow * sunsetBand;

        gl_FragColor = vec4(col, rim * (0.22 + 0.68 * sunSide));
      }
    `,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    transparent: true,
    depthWrite: false,
  });
}

/**
 * Soft Fresnel-faded volumetric Solar Beam for Tellurion mode
 */
export function createSolarBeamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color('#f5d08a') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float edgeFade = pow(abs(dot(N, V)), 1.65);
        float lengthFade = smoothstep(0.0, 0.18, vUv.y) * (1.0 - smoothstep(0.65, 1.0, vUv.y));
        float alpha = edgeFade * lengthFade * 0.16;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

/**
 * Custom GLSL Animated Solar Plasma Photosphere with Granulation & Limb Darkening
 */
export function createSunPlasmaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vPosition;
      varying vec3 vWorldPos;
      void main() {
        vNormal = normalize(mat3(modelMatrix) * normal);
        vPosition = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vPosition;
      varying vec3 vWorldPos;

      // Compact 3D value noise for solar convection granulation
      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.52;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.05 + vec3(0.15, -0.11, 0.08);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 p = normalize(vPosition) * 3.8;
        float n1 = fbm(p + vec3(uTime * 0.12, uTime * 0.08, -uTime * 0.06));
        float n2 = fbm(p * 2.1 - vec3(uTime * 0.16, -uTime * 0.1, uTime * 0.12) + n1 * 1.4);
        float plasma = clamp(n1 * 0.55 + n2 * 0.65, 0.0, 1.0);

        // Limb darkening
        vec3 V = normalize(cameraPosition - vWorldPos);
        float center = clamp(dot(normalize(vNormal), V), 0.0, 1.0);
        float limb = pow(center, 0.45);

        vec3 deepOrange = vec3(0.76, 0.16, 0.02);
        vec3 midOrange = vec3(0.98, 0.46, 0.06);
        vec3 hotYellow = vec3(1.0, 0.88, 0.42);
        vec3 coreWhite = vec3(1.0, 0.98, 0.86);

        vec3 col = mix(deepOrange, midOrange, smoothstep(0.15, 0.52, plasma));
        col = mix(col, hotYellow, smoothstep(0.48, 0.78, plasma));
        col = mix(col, coreWhite, smoothstep(0.78, 0.96, plasma) * limb);

        // Slight sunspot darkening
        float spot = smoothstep(0.24, 0.16, n1 * n2);
        col *= (1.0 - spot * 0.55);

        // Bright emissive output for selective bloom
        col *= (0.72 + 0.68 * limb);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Custom GLSL Saturn Ring Shader with real-time Planetary Shadow cast by Saturn onto its rings
 */
export function createSaturnRingShadowMaterial(ringMap: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uRingMap: { value: ringMap },
      uSunPosition: { value: new THREE.Vector3(0, 1.2, 0) },
      uPlanetPosition: { value: new THREE.Vector3(34, 1.2, 0) },
      uPlanetRadius: { value: 1.9 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uRingMap;
      uniform vec3 uSunPosition;
      uniform vec3 uPlanetPosition;
      uniform float uPlanetRadius;

      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        vec4 tex = texture2D(uRingMap, vUv);
        if (tex.a < 0.02) discard;

        // Ray from ring point toward Sun: test intersection with Saturn sphere
        vec3 toSun = normalize(uSunPosition - vWorldPos);
        vec3 toPlanet = uPlanetPosition - vWorldPos;
        float proj = dot(toPlanet, toSun);
        float shadow = 1.0;
        if (proj > 0.0) {
          vec3 perp = toPlanet - toSun * proj;
          float d = length(perp);
          shadow = mix(0.12, 1.0, smoothstep(uPlanetRadius * 0.94, uPlanetRadius * 1.06, d));
        }

        vec3 col = tex.rgb * (0.14 + 0.92 * shadow);
        gl_FragColor = vec4(col, tex.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
}

/**
 * Custom GLSL Aurora Borealis & Australis Curtain Shader (brightest on Earth's night side)
 */
export function createAuroraMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunPosition: { value: new THREE.Vector3(0, 1.2, 0) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunPosition;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec3 L = normalize(uSunPosition - vWorldPos);
        vec3 N = normalize(vWorldNormal);
        float nightMask = 1.0 - smoothstep(-0.15, 0.25, dot(N, L));

        // Vertical flowing aurora curtains
        float wave1 = sin(vUv.x * 28.0 + uTime * 1.4 + sin(vUv.x * 9.0 - uTime * 0.7) * 2.0);
        float wave2 = sin(vUv.x * 46.0 - uTime * 1.9);
        float curtain = smoothstep(-0.2, 0.9, wave1 * 0.65 + wave2 * 0.35);

        // Vertical fade (bright bottom emerald edge, soft fading violet top)
        float vertFade = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y));

        vec3 emerald = vec3(0.12, 0.95, 0.55);
        vec3 violet = vec3(0.62, 0.25, 0.96);
        vec3 col = mix(emerald, violet, smoothstep(0.18, 0.85, vUv.y));

        float alpha = curtain * vertFade * (0.28 + 0.72 * nightMask) * 0.72;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col * 1.3, alpha);
      }
    `,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
}

/**
 * Reusable Fresnel Atmospheric Rim Halo Shader for Venus, Mars, Jupiter, Uranus, Neptune
 */
export function createPlanetAtmosphereMaterial(
  colorHex: string,
  intensity = 0.55
): THREE.ShaderMaterial {
  const c = new THREE.Color(colorHex);
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunPosition: { value: new THREE.Vector3(0, 1.2, 0) },
      uColor: { value: c },
      uIntensity: { value: intensity },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunPosition;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunPosition - vWorldPos);
        float rim = pow(clamp(1.0 - max(dot(N, V), 0.0), 0.0, 1.0), 3.4);
        float sunSide = smoothstep(-0.3, 0.65, dot(N, L));
        gl_FragColor = vec4(uColor, rim * uIntensity * (0.2 + 0.8 * sunSide));
      }
    `,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    transparent: true,
    depthWrite: false,
  });
}

/**
 * Subtle Twinkling Deep-Space Starfield Shader
 */
export function createTwinklingStarsMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      varying vec3 vColor;
      varying float vTwinkle;
      uniform float uTime;
      uniform float uPixelRatio;

      void main() {
        vColor = color;
        vTwinkle = 0.72 + 0.28 * sin(uTime * 1.6 + aPhase);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * (320.0 / max(1.0, -mvPosition.z));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float core = smoothstep(0.5, 0.05, d);
        gl_FragColor = vec4(vColor * vTwinkle, core * 0.92);
      }
    `,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Cinematic 360° Deep-Space Skybox GLSL Shader:
 * - Renders the real ESO 4K Milky Way photographic panorama
 * - Enhances dynamic range (deep obsidian voids, glowing amber/magenta Sagittarius bulge, crisp dark dust rifts)
 * - Adds subtle volumetric animated H-alpha / O-III cosmic nebula shimmer along the galactic plane
 */
export function createCinematicSkyboxMaterial(skyMap: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSkyMap: { value: skyMap },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vDir;
      void main() {
        vUv = uv;
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSkyMap;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vDir;

      float hash3(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise3(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
              mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
              mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      float fbm3(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise3(p);
          p = p * 2.07 + vec3(0.13, -0.17, 0.21);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 tex = texture2D(uSkyMap, vUv).rgb;
        float lum = dot(tex, vec3(0.299, 0.587, 0.114));

        // High-contrast cinematic grade with highlight compression:
        // keeps dark space pitch-obsidian AND preserves every fine dark dust filament inside the bright Sagittarius core!
        vec3 crushed = max(tex - vec3(0.018), vec3(0.0));
        vec3 contrast = pow(crushed, vec3(1.22)) * 1.42;

        // Emphasize warm golden-amber galactic bulge & subtle H-alpha rose/indigo emission nebulae (like IMG_8688.PNG)
        float bandMask = exp(-pow((vUv.y - 0.5) * 5.2, 2.0));
        float coreMask = exp(-pow((vUv.x - 0.5) * 3.8, 2.0)) * bandMask;

        // Subtle slowly drifting 3D FBM cosmic nebula veil along the galactic plane
        vec3 np = vDir * 3.8;
        float neb1 = fbm3(np + vec3(uTime * 0.004, -uTime * 0.003, uTime * 0.002));
        float neb2 = fbm3(np * 2.3 - vec3(uTime * 0.005, uTime * 0.003, 0.0) + neb1);

        vec3 warmCoreTint = vec3(1.0, 0.48, 0.14) * coreMask * smoothstep(0.07, 0.50, lum) * 0.42;
        vec3 magentaHAlpha = vec3(0.86, 0.26, 0.58) * bandMask * smoothstep(0.44, 0.84, neb2) * smoothstep(0.06, 0.34, lum) * 0.26;
        vec3 cyanOIII = vec3(0.22, 0.56, 0.98) * bandMask * smoothstep(0.42, 0.82, neb1) * smoothstep(0.04, 0.30, lum) * 0.20;

        vec3 rawCol = contrast + warmCoreTint + magentaHAlpha + cyanOIII;
        // Soft shoulder roll-off below bloom threshold (0.82) so dark Great Rift dust lanes stay razor-sharp
        vec3 finalCol = (rawCol * 0.84) / (vec3(1.0) + rawCol * 0.68);
        gl_FragColor = vec4(finalCol, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
}

/**
 * Animated Volumetric Logarithmic Spiral Solar Dust Disc Shader (inspired by IMG_8688.PNG):
 * - Crisp sculpted golden protoplanetary dust waves & dark orbital gaps illuminated radially by the Sun
 */
export function createSpiralDustDiscMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;

      float hash2(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
          mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float fbm2(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise2(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0 || r < 0.055) discard;

        float angle = atan(p.y, p.x);
        // Sculpted logarithmic spiral waves & gossamer concentric dust ridges (like IMG_8688.PNG)
        float spiral1 = sin(angle * 2.0 - log(r + 0.065) * 10.5 - uTime * 0.16);
        float spiral2 = sin(angle * 3.0 - log(r + 0.085) * 15.5 + uTime * 0.09);
        float ridge = pow(0.5 + 0.5 * (spiral1 * 0.65 + spiral2 * 0.35), 2.8);

        vec2 flowUv = vec2(cos(angle - uTime * 0.025), sin(angle - uTime * 0.025)) * r * 6.5;
        float dustNoise = fbm2(flowUv + vec2(r * 5.5 - uTime * 0.04, ridge));
        float fineLanes = pow(0.5 + 0.5 * sin(r * 56.0 + dustNoise * 3.8 - spiral1 * 1.4), 2.4);

        // Outer icy-silver Kuiper dust streamer (matching the outer luminous filament in IMG_8688.PNG)
        float outerFilament = exp(-pow((r - 0.64 + 0.03 * sin(angle * 2.0 + dustNoise * 2.5)) * 18.0, 2.0));

        float radialFalloff = pow(1.0 - smoothstep(0.055, 0.98, r), 2.15);
        float innerCut = smoothstep(0.055, 0.10, r);

        vec3 hotGold = vec3(1.0, 0.74, 0.28);
        vec3 deepAmber = vec3(0.88, 0.40, 0.10);
        vec3 outerCosmic = vec3(0.42, 0.62, 0.92);

        vec3 col = mix(hotGold, deepAmber, smoothstep(0.08, 0.38, r));
        col = mix(col, outerCosmic, smoothstep(0.44, 0.85, r));

        float structure = 0.09 + 0.72 * ridge * (0.35 + 0.65 * fineLanes) + 0.24 * dustNoise * fineLanes;
        float alpha = radialFalloff * innerCut * structure * 0.46 + outerFilament * (0.35 + 0.65 * dustNoise) * 0.14;
        if (alpha < 0.004) discard;

        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}

/**
 * Volumetric 4-Arm Barred Spiral Milky Way Midplane GLSL Shader for "Kozmik Akış" Mode:
 * - Renders silky logarithmic spiral arms, golden Sagittarius A* central bar, dark dust lanes,
 *   and subtle galactocentric polar coordinate grid lines on the Z=0 Galactic Plane
 */
export function createMilkyWayDiscMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;

      float hash21(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        // Slowly rotate spiral galaxy field
        float rot = uTime * 0.032;
        float c = cos(rot);
        float s = sin(rot);
        vec2 pr = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
        float ang = atan(pr.y, pr.x);

        // Central Galactic Bar + glowing Sagittarius A* bulge
        vec2 barP = vec2(pr.x * 0.58, pr.y * 1.45);
        float barMask = exp(-dot(barP, barP) * 26.0);
        float corePin = exp(-r * r * 140.0);

        // 2 primary + 2 secondary logarithmic spiral arms (Scutum-Centaurus, Perseus, Sagittarius, Norma)
        float logR = log(max(r, 0.045));
        float armPhase2 = ang * 2.0 - logR * 5.4;
        float armPhase4 = ang * 4.0 - logR * 10.8 + 0.6;
        float primaryArms = pow(0.5 + 0.5 * cos(armPhase2), 2.8);
        float secondaryArms = pow(0.5 + 0.5 * cos(armPhase4), 3.6);

        float cloudFbm = fbm(pr * 7.5 + vec2(primaryArms * 0.8, -secondaryArms * 0.6));
        float fineDust = fbm(pr * 18.0 + cloudFbm * 1.6);

        // Crisp concentric stardust rings (matching the luminous concentric trails in image.png)
        float dustRings = pow(0.5 + 0.5 * sin(r * 46.0 + cloudFbm * 2.4), 3.0) * 0.35;

        // Dark dust lane carving along inner spiral edge
        float dustCarve = smoothstep(0.22, 0.68, fineDust + 0.25);

        float discEnvelope = smoothstep(1.0, 0.14, r) * smoothstep(0.03, 0.13, r);
        float spiralDensity = (primaryArms * 0.68 + secondaryArms * 0.38 + dustRings) * discEnvelope * dustCarve;

        vec3 coreGold = vec3(1.0, 0.76, 0.32);
        vec3 warmAmber = vec3(0.96, 0.52, 0.14);
        vec3 obBlue = vec3(0.32, 0.64, 0.98);
        vec3 hiiRose = vec3(0.92, 0.34, 0.62);

        vec3 armCol = mix(warmAmber, obBlue, smoothstep(0.14, 0.68, r));
        armCol = mix(armCol, hiiRose, smoothstep(0.58, 0.86, fineDust) * primaryArms * 0.5);

        vec3 rawCol = armCol * spiralDensity * (0.52 + 0.75 * cloudFbm)
                    + coreGold * (barMask * 0.52 + corePin * 0.46);

        // Subtle scientific galactocentric polar grid on Galactic Midplane (Z = 0)
        float ringGrid = smoothstep(0.965, 0.998, cos(r * 31.4159));
        float spokeGrid = smoothstep(0.992, 0.9995, cos(ang * 12.0)) * smoothstep(0.08, 0.2, r);
        float gridMask = (ringGrid * 0.065 + spokeGrid * 0.04) * smoothstep(0.96, 0.35, r);
        rawCol += vec3(0.35, 0.68, 0.95) * gridMask;

        // Smooth shoulder compression below bloom threshold so spiral arms & bar never blow out to white
        vec3 col = (rawCol * 0.84) / (vec3(1.0) + rawCol * 0.52);
        float alpha = clamp((spiralDensity * 0.56 + barMask * 0.54 + corePin * 0.58 + gridMask), 0.0, 0.78);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}
