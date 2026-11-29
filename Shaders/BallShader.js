/**
 * Procedural Heavy Wrecking-Ball Core GLSL Shader
 */
window.CC = window.CC || {};

window.CC.BallShader = {
    vertex: `
        attribute vec2 a_quadPos;
        varying vec2 v_localUV;

        uniform vec2 u_resolution;
        uniform vec2 u_ballScreenPos;
        uniform float u_ballRadius;

        void main() {
            v_localUV = a_quadPos;
            vec2 pixelPos = u_ballScreenPos + a_quadPos * (u_ballRadius * 1.06);
            vec2 clipPos = vec2(
                (pixelPos.x / u_resolution.x) * 2.0 - 1.0,
                1.0 - (pixelPos.y / u_resolution.y) * 2.0
            );
            gl_Position = vec4(clipPos, 0.0, 1.0);
        }
    `,

    fragment: `
        precision highp float;
        varying vec2 v_localUV;

        uniform float u_angle;
        uniform float u_angularVel;
        uniform float u_storageFill;
        uniform float u_storageSlosh;
        uniform float u_suctionPulse;
        uniform vec3 u_metalBase;
        uniform vec3 u_metalHighlight;
        uniform vec3 u_rimColor;
        uniform vec3 u_accentColor;
        uniform vec3 u_dustFillDark;
        uniform vec3 u_dustFillLight;
        uniform vec3 u_glassTint;
        uniform float u_wearScale;

        float hash12(vec2 p) {
            vec3 p3  = fract(vec3(p.xyx) * 0.1031);
            p3 += dot(p3, p3.yzx + 33.33);
            return fract((p3.x + p3.y) * p3.z);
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
            for (int i = 0; i < 4; i++) {
                v += a * valueNoise(p);
                p *= 2.12;
                a *= 0.5;
            }
            return v;
        }

        void main() {
            vec2 p = v_localUV * 1.06;
            float r2 = dot(p, p);
            if (r2 > 1.0) {
                discard;
            }

            float edgeAlpha = smoothstep(1.0, 0.955, r2);

            float z = sqrt(max(0.0, 1.0 - r2));
            vec3 N = normalize(vec3(p.x, p.y, z));

            float c = cos(-u_angle);
            float s = sin(-u_angle);
            vec3 rotP = vec3(
                p.x * c - p.y * s,
                p.x * s + p.y * c,
                z
            );

            float lat = rotP.y;
            float lon = atan(rotP.x, rotP.z);

            vec2 metalUV = vec2(lon * 2.2, lat * 3.2) * u_wearScale;
            float grain = fbm(vec2(metalUV.x * 2.5, metalUV.y * 0.8));
            float pitting = fbm(metalUV * 1.8 + vec2(13.4, 7.1));

            float seamA = abs(rotP.y);
            float seamB = abs(rotP.x);
            float grooveA = smoothstep(0.015, 0.055, seamA);
            float grooveB = smoothstep(0.015, 0.055, seamB);
            float armorGroove = min(grooveA, grooveB);

            float hazardBand = smoothstep(0.17, 0.14, seamA) * smoothstep(0.05, 0.075, seamA);
            float chevrons = step(0.5, fract((lon * 3.8197 + rotP.y * 4.0)));

            float boltAngle = mod(atan(rotP.y, rotP.x) + 3.14159265, 0.78539816) - 0.392699;
            float boltRadial = length(rotP.xy);
            float boltDist = length(vec2(boltAngle * boltRadial, boltRadial - 0.62));
            float boltMask = smoothstep(0.075, 0.045, boltDist);
            float boltCore = smoothstep(0.04, 0.02, boltDist);

            vec3 bumpN = normalize(N + vec3(
                (grain - 0.5) * 0.16 + (1.0 - grooveB) * sign(rotP.x) * 0.25,
                (pitting - 0.5) * 0.16 + (1.0 - grooveA) * sign(rotP.y) * 0.25,
                boltMask * 0.22
            ));

            vec3 albedo = mix(u_metalBase * 0.75, u_metalBase * 1.35, grain);
            albedo *= (0.45 + 0.55 * armorGroove);

            float wearMask = smoothstep(0.28, 0.72, pitting);
            vec3 stripeCol = mix(vec3(0.08, 0.09, 0.11), u_accentColor, chevrons);
            albedo = mix(albedo, stripeCol, hazardBand * (0.45 + 0.55 * wearMask));

            albedo = mix(albedo, u_metalHighlight * 0.85, boltMask * (1.0 - boltCore * 0.5));

            vec3 lightDir = normalize(vec3(-0.48, -0.62, 0.62));
            vec3 viewDir = vec3(0.0, 0.0, 1.0);
            vec3 halfDir = normalize(lightDir + viewDir);

            float NdotL = max(dot(bumpN, lightDir), 0.0);
            float specBroad = pow(max(dot(bumpN, halfDir), 0.0), 14.0) * (0.4 + 0.6 * grain);
            float specSharp = pow(max(dot(bumpN, halfDir), 0.0), 64.0) * 0.7;

            float fresnel = pow(1.0 - max(dot(N, viewDir), 0.0), 3.2);
            float groundBounce = smoothstep(0.0, 0.9, N.y) * 0.28;

            vec3 color = albedo * (0.28 + 0.85 * NdotL + groundBounce);
            color += u_metalHighlight * (specBroad * 0.55 + specSharp * 0.45) * armorGroove;
            color += u_rimColor * fresnel * 0.42;

            float hubRadius = length(p);

            // Recessed armored glass dust-storage porthole (world gravity-leveled, does not spin upside-down)
            float glassR = 0.64;
            float bezelOuter = 0.72;
            float inBezel = smoothstep(bezelOuter, bezelOuter - 0.025, hubRadius) * smoothstep(glassR - 0.01, glassR + 0.02, hubRadius);
            float inGlass = smoothstep(glassR + 0.015, glassR - 0.015, hubRadius);

            if (inBezel > 0.01) {
                float bezelShade = 0.45 + 0.55 * max(0.0, dot(normalize(p), vec2(-0.55, -0.75)));
                vec3 bezelCol = mix(u_metalBase * 0.7, u_metalHighlight * 0.85, bezelShade);
                color = mix(color, bezelCol, inBezel * 0.92);
            }

            if (inGlass > 0.01) {
                // Dark hollow interior tank chamber behind the glass
                float innerDepth = smoothstep(0.0, glassR, hubRadius);
                vec3 chamberBg = vec3(0.045, 0.055, 0.070) * (1.0 - innerDepth * 0.45);

                // Subtle graduated level tick marks etched on the glass walls
                float tickY = abs(mod(p.y + 0.64, 0.32) - 0.16);
                float tickMask = smoothstep(0.018, 0.006, tickY) * smoothstep(0.36, 0.46, abs(p.x));
                chamberBg += u_glassTint * tickMask * 0.16;

                // Gravity-leveled stone dust fill inside the glass chamber (+glassR = bottom, -glassR = top)
                float fillLevel = clamp(u_storageFill, 0.0, 1.0);
                float wave = (valueNoise(vec2(p.x * 9.0 + u_storageSlosh * 4.0, 2.3)) - 0.5) * 0.04;
                float surfaceY = mix(glassR + 0.02, -glassR + 0.04, fillLevel) + p.x * u_storageSlosh + wave;

                float dustMask = smoothstep(surfaceY - 0.022, surfaceY + 0.022, p.y) * step(0.003, fillLevel);
                float dustGrain = valueNoise(p * 26.0 + vec2(3.1, 7.4)) * 0.6 + valueNoise(p * 54.0) * 0.4;
                float depthGrad = clamp((p.y - surfaceY) / max(0.15, glassR - surfaceY), 0.0, 1.0);
                vec3 dustCol = mix(u_dustFillLight, u_dustFillDark, depthGrad * 0.72);
                dustCol *= (0.82 + 0.36 * dustGrain);

                // Bright top crust/meniscus on the dust surface
                float meniscus = exp(-pow((p.y - surfaceY) / 0.045, 2.0)) * step(0.003, fillLevel);
                dustCol = mix(dustCol, u_dustFillLight * 1.28, meniscus * 0.65);

                vec3 glassInterior = mix(chamberBg, dustCol, dustMask);

                // Subtle cyan intake flash when actively sucking dust
                glassInterior += vec3(0.22, 0.68, 0.92) * u_suctionPulse * 0.14 * (1.0 - innerDepth * 0.5);

                // Curved laminated glass specular arc (upper-left) & inner rim refraction
                vec2 arcCenter = vec2(-0.22, -0.24);
                float arcDist = length((p - arcCenter) * vec2(1.0, 1.45));
                float glassSpec = smoothstep(0.34, 0.10, arcDist) * smoothstep(0.16, 0.34, hubRadius) * 0.36;
                float glassRim = smoothstep(glassR * 0.72, glassR, hubRadius) * 0.34;
                float glassShadow = smoothstep(glassR * 0.84, glassR, hubRadius) * 0.48;

                vec3 glassFinal = glassInterior * (1.0 - glassShadow) + u_glassTint * (glassSpec + glassRim);
                color = mix(color, glassFinal, inGlass);
            }

            float hubSocket = smoothstep(0.28, 0.20, hubRadius);
            color *= (1.0 - hubSocket * 0.35);

            gl_FragColor = vec4(color, edgeAlpha);
        }
    `
};
