/**
 * Grounded Sculpted Stone Polygon GLSL Shader with Persistent Impact Scars
 * Renders intact cubes and chipped convex stone shards with natural chiseled bevels,
 * subtle faceted rock plates, fine mineral grain, rotation-aware 3D lighting, and
 * localized impact scars that deepen with repeated hits until a shard chips off.
 * Purely static surface material (lighting shifts only with rotation).
 */
window.CC = window.CC || {};

window.CC.CubeShader = {
    vertex: `
        attribute vec2 a_quadPos;
        varying vec2 v_localPx;

        uniform vec2 u_resolution;
        uniform vec2 u_cubeScreenPos;
        uniform vec2 u_boundHalfSize;
        uniform float u_angle;

        void main() {
            // Pad bounding quad slightly for organic chiseled rock edges & anti-aliasing
            vec2 localPx = a_quadPos * (u_boundHalfSize + vec2(6.0));
            v_localPx = localPx;

            float c = cos(u_angle);
            float s = sin(u_angle);
            vec2 rotatedPx = vec2(
                localPx.x * c - localPx.y * s,
                localPx.x * s + localPx.y * c
            );
            vec2 pixelPos = u_cubeScreenPos + rotatedPx;
            vec2 clipPos = vec2(
                (pixelPos.x / u_resolution.x) * 2.0 - 1.0,
                1.0 - (pixelPos.y / u_resolution.y) * 2.0
            );
            gl_Position = vec4(clipPos, 0.0, 1.0);
        }
    `,

    fragment: `
        precision highp float;
        varying vec2 v_localPx;

        uniform vec2 u_origHalfSize;
        uniform vec2 u_texOffset;
        uniform float u_angle;
        uniform float u_seed;
        uniform int u_vertCount;
        uniform vec2 u_verts[16];

        // Persistent localized impact scars: vec4(localX, localY, damage01, radiusPx)
        uniform int u_scarCount;
        uniform vec4 u_scars[8];

        uniform vec3 u_stoneBase;
        uniform vec3 u_stoneLight;
        uniform vec3 u_stoneDark;
        uniform vec3 u_stoneWarm;
        uniform vec3 u_inkColor;
        uniform vec3 u_rimColor;
        uniform float u_grainScale;
        uniform float u_outlineWidth;

        float hash12(vec2 p) {
            vec3 p3 = fract(vec3(p.xyx) * 0.1031);
            p3 += dot(p3, p3.yzx + 33.33);
            return fract((p3.x + p3.y) * p3.z);
        }

        vec2 hash22(vec2 p) {
            vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
            p3 += dot(p3, p3.yzx + 33.33);
            return fract((p3.xx + p3.yz) * p3.zy);
        }

        float valueNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
                mix(hash12(i + vec2(0.0, 0.0)), hash12(i + vec2(1.0, 0.0)), u.x),
                mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
                u.y
            );
        }

        float fbm(vec2 p) {
            float v = 0.0;
            float a = 0.5;
            mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
            for (int i = 0; i < 4; i++) {
                v += a * valueNoise(p);
                p = rot * p * 2.06 + vec2(13.7, 27.3);
                a *= 0.5;
            }
            return v;
        }

        // Exact-edge Voronoi for sculpted angular stone cleavage facets
        // Returns vec4(edgeDist, cellId, cellTiltX, cellTiltY)
        vec4 voronoiStoneFacets(vec2 x) {
            vec2 n = floor(x);
            vec2 f = fract(x);

            vec2 mg = vec2(0.0);
            vec2 mr = vec2(0.0);
            float md = 8.0;
            vec2 bestRand = vec2(0.5);

            for (int j = -1; j <= 1; j++) {
                for (int i = -1; i <= 1; i++) {
                    vec2 g = vec2(float(i), float(j));
                    vec2 o = hash22(n + g);
                    vec2 r = g + (0.14 + 0.72 * o) - f;
                    float d = dot(r, r);
                    if (d < md) {
                        md = d;
                        mr = r;
                        mg = g;
                        bestRand = o;
                    }
                }
            }

            float edgeDist = 8.0;
            for (int j = -1; j <= 1; j++) {
                for (int i = -1; i <= 1; i++) {
                    vec2 g = mg + vec2(float(i), float(j));
                    vec2 o = hash22(n + g);
                    vec2 r = g + (0.14 + 0.72 * o) - f;
                    vec2 diff = r - mr;
                    if (dot(diff, diff) > 0.0001) {
                        float d = dot(0.5 * (mr + r), normalize(diff));
                        edgeDist = min(edgeDist, d);
                    }
                }
            }

            float cellId = fract(bestRand.x * 1.73 + bestRand.y * 2.91);
            vec2 tilt = (bestRand - 0.5) * 1.1;
            return vec4(edgeDist, cellId, tilt.x, tilt.y);
        }

        void main() {
            // 1. Exact general simple polygon SDF in local pixel space (supports both convex & concave polygons)
            vec2 firstV = u_verts[0];
            vec2 prevV = firstV;
            float dMinSq = 1e20;
            float dSecondMinSq = 1e20;
            vec2 closestNormal = vec2(0.0, -1.0);
            float polySign = 1.0;

            for (int i = 1; i < 16; i++) {
                if (i >= u_vertCount) break;
                vec2 currV = u_verts[i];
                vec2 e = currV - prevV;
                float eLenSq = max(dot(e, e), 0.0001);
                float eLen = sqrt(eLenSq);
                vec2 n = vec2(e.y, -e.x) / eLen;

                vec2 w = v_localPx - prevV;
                float t = clamp(dot(w, e) / eLenSq, 0.0, 1.0);
                vec2 diff = w - e * t;
                float segSq = dot(diff, diff);
                if (segSq < dMinSq) {
                    dSecondMinSq = dMinSq;
                    dMinSq = segSq;
                    closestNormal = n;
                } else if (segSq < dSecondMinSq) {
                    dSecondMinSq = segSq;
                }

                bvec3 cond = bvec3(v_localPx.y >= prevV.y, v_localPx.y < currV.y, e.x * w.y > e.y * w.x);
                if (all(cond) || all(not(cond))) {
                    polySign = -polySign;
                }

                prevV = currV;
            }

            // Closing edge: prevV -> firstV
            {
                vec2 e = firstV - prevV;
                float eLenSq = max(dot(e, e), 0.0001);
                float eLen = sqrt(eLenSq);
                vec2 n = vec2(e.y, -e.x) / eLen;

                vec2 w = v_localPx - prevV;
                float t = clamp(dot(w, e) / eLenSq, 0.0, 1.0);
                vec2 diff = w - e * t;
                float segSq = dot(diff, diff);
                if (segSq < dMinSq) {
                    dSecondMinSq = dMinSq;
                    dMinSq = segSq;
                    closestNormal = n;
                } else if (segSq < dSecondMinSq) {
                    dSecondMinSq = segSq;
                }

                bvec3 cond = bvec3(v_localPx.y >= prevV.y, v_localPx.y < firstV.y, e.x * w.y > e.y * w.x);
                if (all(cond) || all(not(cond))) {
                    polySign = -polySign;
                }
            }

            float rawSDF = polySign * sqrt(dMinSq);

            // Continuous original-block UV coordinates so stone facets & grain match seamlessly across chips
            vec2 p = (v_localPx + u_texOffset) / max(u_origHalfSize, vec2(1.0));
            vec2 seedOff = vec2(
                fract(u_seed * 0.731) * 31.0 + 4.7,
                fract(u_seed * 1.317) * 39.0 + 9.3
            );

            // Subtle natural quarried stone edge roughness
            float edgeChip = (fbm(p * 4.2 + seedOff) - 0.5) * 1.9
                           + (valueNoise(p * 14.0 + seedOff) - 0.5) * 0.65;
            float sdf = rawSDF - edgeChip;

            if (sdf > 1.6) {
                discard;
            }
            float edgeAlpha = 1.0 - smoothstep(-1.0, 1.0, sdf);

            // 2. Sculpted stone facets + natural mineral grain
            vec2 stoneCoord = p * u_grainScale + seedOff;
            vec2 warp = vec2(
                fbm(stoneCoord * 1.6 + vec2(4.2, 1.7)) - 0.5,
                fbm(stoneCoord * 1.6 + vec2(11.9, 8.3)) - 0.5
            ) * 0.32;

            vec4 mainFacet = voronoiStoneFacets(stoneCoord + warp);
            vec4 microFacet = voronoiStoneFacets(stoneCoord * 2.5 - warp * 0.6 + vec2(7.4, 3.1));
            float strata = fbm(stoneCoord * 1.9 + warp * 1.1 + vec2(p.y * 0.9, -p.x * 0.35));
            float fineGrit = valueNoise(stoneCoord * 13.0) * 0.6 + valueNoise(stoneCoord * 27.0) * 0.4;
            float mineralFleck = smoothstep(0.76, 0.90, valueNoise(stoneCoord * 19.0 + vec2(5.1, 2.3)));

            // 3. Chiseled stone perimeter bevel (grounded, smooth-angled rather than cartoon-outlined)
            float edgeDist = -sdf;
            float bevelWidth = 12.0 + (fbm(p * 4.8 + seedOff * 1.2) - 0.5) * 3.0;
            float bevelMask = 1.0 - smoothstep(1.2, bevelWidth, edgeDist);
            float bevelRidge = exp(-pow((edgeDist - bevelWidth) / 2.2, 2.0));

            // Soft corner miter crease where adjacent bevel faces meet (works on convex & concave corners)
            float cornerMiterDiff = abs(sqrt(dSecondMinSq) - sqrt(dMinSq));
            float cornerCrease = (1.0 - smoothstep(0.5, 2.8, cornerMiterDiff)) * bevelMask * 0.35;

            // Construct grounded 3D surface normal in local space (facet tilt + grit + chiseled bevel)
            float gritGradX = valueNoise(stoneCoord * 13.0 + vec2(0.08, 0.0)) - valueNoise(stoneCoord * 13.0 - vec2(0.08, 0.0));
            float gritGradY = valueNoise(stoneCoord * 13.0 + vec2(0.0, 0.08)) - valueNoise(stoneCoord * 13.0 - vec2(0.0, 0.08));
            vec2 sideN = normalize(closestNormal);

            vec2 localN2D = mainFacet.zw * 0.34
                          + microFacet.zw * 0.14
                          + vec2(gritGradX, gritGradY) * 0.42
                          + sideN * (bevelMask * 0.62)
                          - sideN * (bevelRidge * 0.22);

            // Rotate normal into world space
            float c = cos(u_angle);
            float s = sin(u_angle);
            vec2 worldN2D = vec2(
                localN2D.x * c - localN2D.y * s,
                localN2D.x * s + localN2D.y * c
            );
            vec3 N = normalize(vec3(worldN2D, 1.0));

            // Directional studio/industrial lighting (overhead-left key light + warm ground bounce)
            vec3 lightDir = normalize(vec3(-0.48, -0.68, 0.55));
            vec3 viewDir = vec3(0.0, 0.0, 1.0);
            vec3 halfDir = normalize(lightDir + viewDir);

            float NdotL = max(dot(N, lightDir), 0.0);
            // Subtle stylized clarity without harsh cartoon banding
            float sculptedLight = mix(NdotL, smoothstep(0.08, 0.92, NdotL), 0.35);
            float groundBounce = smoothstep(-0.2, 0.85, N.y) * 0.14;

            // Natural warm slate-stone albedo
            vec3 rockCol = mix(u_stoneDark, u_stoneBase, smoothstep(0.18, 0.68, strata));
            rockCol = mix(rockCol, u_stoneLight * 0.92, smoothstep(0.62, 0.92, strata) * 0.42);
            rockCol *= (0.91 + 0.16 * mainFacet.y);

            // Subtle warm mineral tone on some sculpted facets
            float warmPatch = smoothstep(0.66, 0.78, mainFacet.y);
            rockCol = mix(rockCol, u_stoneWarm, warmPatch * 0.42);

            // Fine granite grain & quartz flecks
            rockCol *= (0.93 + 0.14 * fineGrit);
            rockCol = mix(rockCol, u_rimColor, mineralFleck * 0.26);

            // Subtle recessed stone crevices between facets (natural AO, not thick black ink)
            float creviceMain = (1.0 - smoothstep(0.008, 0.042, mainFacet.x)) * 0.58;
            float creviceSub = (1.0 - smoothstep(0.005, 0.026, microFacet.x)) * 0.24;
            float crevices = max(creviceMain, creviceSub);

            // Chiseled bevel ridge catch-light
            float ridgeCatch = bevelRidge * smoothstep(0.20, 0.78, NdotL);
            rockCol = mix(rockCol, u_rimColor, ridgeCatch * 0.34);

            // Apply lighting & occlusion
            float ao = (1.0 - crevices * 0.62) * (1.0 - cornerCrease) * (1.0 - bevelMask * 0.10);
            vec3 litColor = rockCol * ((0.36 + 0.76 * sculptedLight + groundBounce) * ao);

            // Subtle matte mineral specular + tiny quartz glint
            float spec = pow(max(dot(N, halfDir), 0.0), 14.0) * 0.14;
            float glint = pow(max(dot(N, halfDir), 0.0), 40.0) * mineralFleck * 0.35;
            litColor += u_stoneLight * (spec + glint);

            // Darken deep natural stone crevices subtly
            litColor = mix(litColor, u_inkColor, creviceMain * 0.68);

            // 4. Persistent localized impact scars (deepen with repeated hits at the same spot)
            float scarCrackMask = 0.0;
            float scarBruiseMask = 0.0;
            float scarPitMask = 0.0;

            for (int i = 0; i < 8; i++) {
                if (i >= u_scarCount) break;
                vec4 sc = u_scars[i]; // (localX, localY, damage01, radiusPx)
                vec2 toPx = v_localPx - sc.xy;
                float dist = length(toPx);
                float dmg = clamp(sc.z, 0.0, 1.15);
                float rad = max(10.0, sc.w);

                if (dist < rad * 1.45) {
                    float normD = dist / rad;
                    float ang = atan(toPx.y, toPx.x);

                    // Pale crushed-stone scuff bruise around impact center
                    float scuffNoise = valueNoise(v_localPx * 0.18 + sc.xy * 0.07);
                    float bruise = (1.0 - smoothstep(0.15, 0.85, normD)) * (0.45 + 0.55 * scuffNoise) * (0.35 + 0.55 * dmg);
                    scarBruiseMask = max(scarBruiseMask, bruise);

                    // Small dark chipped impact pit right at the hit center
                    float pitR = 0.16 + 0.18 * dmg;
                    float pit = (1.0 - smoothstep(pitR * 0.5, pitR + scuffNoise * 0.12, normD)) * (0.55 + 0.45 * dmg);
                    scarPitMask = max(scarPitMask, pit);

                    // Jagged radial fracture cracks radiating from the scar center
                    float crackFreq = 5.0 + floor(dmg * 4.0);
                    float jitter = (fbm(v_localPx * 0.11 + sc.xy * 0.05) - 0.5) * 1.35;
                    float spoke = abs(sin((ang + sc.x * 0.07 + jitter * 0.45) * crackFreq * 0.5));
                    float crackWidth = (0.045 + 0.075 * dmg) / max(0.32, normD);
                    float crackReach = 1.0 - smoothstep(0.45 + 0.65 * dmg, 0.95 + 0.45 * dmg, normD);
                    float radialCrack = (1.0 - smoothstep(crackWidth * 0.35, crackWidth, spoke)) * crackReach;

                    // Secondary concentric micro-fracture ring when scar is close to chipping off
                    float ringCrack = 0.0;
                    if (dmg > 0.50) {
                        float ringDist = abs(normD - (0.48 + (scuffNoise - 0.5) * 0.18));
                        ringCrack = (1.0 - smoothstep(0.02, 0.08, ringDist)) * smoothstep(0.50, 0.95, dmg) * 0.85;
                    }

                    scarCrackMask = max(scarCrackMask, max(radialCrack, ringCrack) * (0.55 + 0.45 * dmg));
                }
            }

            // Composite crushed-stone bruise, recessed impact pit, and dark fracture cracks
            litColor = mix(litColor, u_rimColor * 0.95, scarBruiseMask * 0.42);
            litColor = mix(litColor, u_stoneDark * 0.42, scarPitMask * 0.72);
            litColor = mix(litColor, u_inkColor * 0.75, clamp(scarCrackMask, 0.0, 1.0) * 0.92);

            // 5. Thin grounded edge shadow (non-cartoony crisp stone silhouette)
            float edgeShadow = 1.0 - smoothstep(0.4, max(1.2, u_outlineWidth), edgeDist);
            litColor = mix(litColor, u_inkColor, edgeShadow * 0.78);

            gl_FragColor = vec4(litColor, edgeAlpha);
        }
    `
};
