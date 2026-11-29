/**
 * Centralized Visual & Shader Tuning Values
 * Stored in Values/ per project architecture guidelines.
 */
window.CC = window.CC || {};

window.CC.VisualValues = {
    concreteShader: {
        baseColorDark: [0.11, 0.12, 0.135],    // Deep charcoal industrial concrete
        baseColorMid: [0.19, 0.205, 0.225],    // Slate concrete midtone
        baseColorHighlight: [0.29, 0.31, 0.34],// Weathered aggregate highlight
        topBevelColor: [0.36, 0.39, 0.43],     // Lit top lip of the concrete slab
        crackDepth: 0.78,                      // Contrast/darkness of procedural cracks
        gritScale: 0.032,                      // High-frequency aggregate noise scale
        macroScale: 0.0045,                    // Large weathering patches scale
        slabJointSpacing: 340.0,               // Pixels between concrete expansion joints
        bumpStrength: 1.85,                    // Normal map perturbation strength
        shockwaveDecay: 2.6,                   // How fast impact ripples fade on concrete
        glassReflection: {
            offsetX: 68.0,                     // Horizontal reflection offset (px) so reflection isn't hidden behind player
            offsetY: -38.0,                    // Vertical reflection offset (px)
            parallaxFactor: 0.08,              // Subtle view-angle parallax shift across the screen
            scale: 0.88,                       // Slightly smaller perspective scale in the background glass plane
            blurRadius: 10.5,                  // Soft optical Gaussian blur radius (px) on laminated observation glass
            opacity: 0.62                      // Overall reflection intensity on glass panes
        }
    },

    ballShader: {
        metalBaseColor: [0.16, 0.175, 0.20],   // Heavy cast-iron / dark gunmetal core
        metalHighlight: [0.68, 0.73, 0.80],    // Specular metallic sheen
        rimColor: [0.38, 0.58, 0.78],          // Cool industrial rim light
        accentStripeColor: [0.92, 0.62, 0.12], // Industrial hazard amber band/rivet accent
        dustFillDark: [0.34, 0.31, 0.27],      // Shaded stone dust inside ball glass hopper
        dustFillLight: [0.66, 0.61, 0.53],     // Sunlit stone dust surface inside ball glass hopper
        glassTint: [0.68, 0.84, 0.94],         // Subtle laminated glass specular tint
        roughness: 0.34,
        wearScale: 4.5
    },

    pistonArm: {
        outerHousingColor: '#232830',
        outerHousingStroke: '#090b0f',
        bevelRimLight: '#7b899e',
        darkMetalCore: '#12151b',
        brassGlandLight: '#f6d365',
        brassGlandMid: '#c48b28',
        brassGlandDark: '#593a0e',
        hazardYellow: '#f5a623',
        hazardBlack: '#14171c',
        innerStageMidColor: '#64748b',
        innerStageLight: '#cbd5e1',
        innerStageDark: '#1e293b',
        chromeRodColor: '#cbd5e1',
        chromeHighlight: '#ffffff',
        chromeHorizonDark: '#334155',
        chromeReflectSky: '#94a3b8',
        jointBoltsColor: '#cbd5e1',
        hydraulicGlowFree: '#38bdf8',          // Cyan actuator indicator when free
        hydraulicGlowPlanted: '#f59e0b',       // Amber load indicator when pushing ground
        hydraulicGlowCrunch: '#ef4444'         // Red overdrive indicator when clenching/crunching
    },

    particles: {
        maxCount: 180,
        sparkColor: '#fbbf24',
        sparkCoreColor: '#fffbeb',
        dustColor: 'rgba(148, 163, 184, 0.55)',
        chipColor: '#334155'
    },

    testBlock: {
        stoneLight: '#9499a1',          // Sunlit chiseled grey granite top facet
        stoneMidLight: '#787d85',       // Quarried grey rock upper-mid tone
        stoneBase: '#5e636b',           // Neutral-cool raw stone core tone
        stoneMidDark: '#464b52',        // Shaded grey stone facet
        stoneShadow: '#2e3238',         // Deep chiseled underside shadow
        outlineColor: '#15171a',        // Crisp stylized rock silhouette stroke
        ridgeHighlight: '#b4b9c2',      // Sharp chiseled fracture ridge highlight
        crackDark: '#1e2126',           // Deep natural fissure / fracture line
        mineralSpeckLight: '#c2c7cf',   // Quartz / mica mineral fleck
        mineralSpeckDark: '#363a40',    // Basalt / biotite dark grain
        mossTint: 'rgba(110, 120, 132, 0.14)' // Subtle cool mineral patina
    },

    cubeShader: {
        stoneBaseColor: [0.46, 0.48, 0.51],     // Neutral-cool quarried granite grey midtone
        stoneLightColor: [0.71, 0.73, 0.76],    // Crisp light grey stone bevel highlight
        stoneDarkColor: [0.25, 0.27, 0.30],     // Shaded slate-grey crevice & underside tone
        stoneWarmColor: [0.40, 0.42, 0.45],     // Subtle darker slate-grey mineral facet variation
        inkColor: [0.09, 0.10, 0.12],           // Deep charcoal mineral fissure & edge shadow
        rimColor: [0.84, 0.86, 0.89],           // Crisp cool-grey stone ridge highlight
        grainScale: 1.75,                       // Sculpted angular stone facet scale
        outlineWidth: 1.5                       // Thin, grounded edge shadow (non-cartoony)
    },

    wallLever: {
        baseDark: '#1e2430',
        baseMid: '#475569',
        baseLight: '#94a3b8',
        baseSpecular: '#e2e8f0',
        baseShadow: '#0b0e14',
        slotDark: '#07090d',
        stroke: '#090b0f',
        shaftLight: '#f8fafc',
        shaftMid: '#94a3b8',
        shaftDark: '#1e293b',
        knobHighlight: '#fca5a5',
        knobBright: '#ef4444',
        knobMid: '#dc2626',
        knobDark: '#991b1b',
        knobShadow: '#651010',
        knobGlow: '#ff6b6b',
        ledReady: '#38bdf8',
        ledCooldown: '#f59e0b',
        ledTriggered: '#22c55e',
        baseRadius: 7
    },

    roofPipe: {
        metalDark: '#0f141c',
        metalMid: '#2c3544',
        metalLight: '#64748b',
        metalSpecular: '#f8fafc',
        metalHorizon: '#1a202c',
        metalBounce: '#94a3b8',
        strokeColor: '#090b0f',
        boreInteriorDark: '#05070a',
        boreInteriorMid: '#10141d',
        brassAccentLight: '#f6d365',
        brassAccentMid: '#c48b28',
        brassAccentDark: '#593a0e',
        hazardYellow: '#f5a623',
        hazardBlack: '#14171c',
        indicatorReady: '#38bdf8',
        indicatorDrop: '#22c55e',
        indicatorCooldown: '#f59e0b'
    }
};
