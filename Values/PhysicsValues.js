/**
 * Centralized Physics & Player Tuning Values
 * Stored in Values/ per project architecture guidelines.
 */
window.CC = window.CC || {};

window.CC.PhysicsValues = {
    world: {
        gravity: 1850,          // px/s^2 downward gravity
        airDrag: 0.996,         // velocity damping in air
        subSteps: 8,            // physics sub-steps per frame for stiff, stable leverage
        maxDeltaTime: 0.033     // cap frame delta to avoid explosions
    },

    room: {
        width: 3000,            // distance (px) between left and right concrete side walls
        height: 1100,           // distance (px) between concrete floor and concrete roof
        minWidth: 320,          // minimum allowed room width (px)
        minHeight: 360,         // minimum allowed room height (px)
        wallRestitution: 0.22,  // bounce coefficient on side concrete walls & roof
        wallFriction: 0.88      // sliding friction along side concrete walls & roof
    },

    camera: {
        followSpeedX: 6.5,      // horizontal camera tracking speed
        followSpeedY: 6.5,      // vertical camera tracking speed (follows player up & down)
        verticalOffsetRatio: 0.56 // screen height ratio where the player ball sits vertically
    },

    testBlock: {
        enabled: false,          // no default cube on startup; cubes are dispensed via the wall lever
        width: 200,              // px width of the physics stone block
        height: 200,             // px height of the physics stone block
        mass: 8.5,               // kg mass of the block (ball is 14.0)
        restitution: 0.24,       // bounce coefficient
        friction: 0.82,          // floor & surface sliding friction
        angularDamping: 0.98,    // rotational damping
        spawnOffsetX: 220,       // initial X offset from room center
        spawnOffsetY: -60        // initial Y offset above floor
    },

    wallLever: {
        offsetFromGroundY: 130,      // vertical distance (px) of the lever pivot above floor on the right wall
        housingDepth: 26,            // steel mounting box depth protruding from right wall (px)
        housingHeight: 156,          // outer armored plate vertical height (px)
        pivotInsetX: 18,             // horizontal distance (px) from right wall to lever axle pivot
        armLength: 78,               // length (px) of the lever shaft from pivot to handle center
        handleRadius: 18,            // radius (px) of the spherical lever grip knob
        grabPadding: 14,             // extra forgiving grab radius (px) for the mechanical claw
        maxSwingAngle: 0.65,         // half-sweep angle (rad) from horizontal (~37 deg down to ~37 deg up)
        leverInertia: 165000,        // rotational inertia for weighty, tactile lever throw
        returnGravity: 2.6,          // downward gravity pull (pos/s^2) when released before latching
        dropGravity: 5.2,            // downward drop acceleration (pos/s^2) when cooldown finishes
        damping: 0.035,              // viscous pivot damping factor
        triggerPosition: 0.88,       // normalized height (0=down, 1=up) that latches & fires the dispenser
        resetPosition: 0.15          // normalized height below which the lever is ready to be pulled again
    },

    roofPipe: {
        offsetXFromCenter: 0,        // horizontal offset from room center on the roof (0 = centered)
        pipeWidth: 256,              // outer diameter (px) of the metallic drop chute (fits 200px cube)
        boreWidth: 212,              // inner hollow bore diameter (px) where 200px blocks emerge
        pipeLength: 104,             // how far (px) the pipe extends down from the concrete roof
        flangeWidth: 314,            // upper ceiling mounting flange width (px)
        flangeHeight: 26,            // upper ceiling mounting flange thickness (px)
        nozzleRimHeight: 22,         // bottom reinforced nozzle lip height (px)
        ejectSpeedY: 180,            // initial downward velocity (px/s) of dispensed block
        ejectSpeedXVariance: 24,     // slight horizontal jitter (px/s) on drop
        ejectAngularVariance: 0.55,  // slight rotational tumble (rad/s) on drop
        maxBlocksInRoom: 24          // safety cap so old blocks recycle if dozens are spawned
    },

    ground: {
        heightRatio: 0.24,      // portion of screen height occupied by concrete ground
        minHeightPx: 170,       // minimum pixel height of the concrete slab
        restitution: 0.22,      // heavy wrecking ball low bounce on concrete
        friction: 0.88,         // rolling traction on concrete
        surfaceSlopeAmplitude: 0 // flat industrial slab by default (expandable to terrain)
    },

    ball: {
        radius: 50,             // px radius of the heavy wrecking-ball core
        mass: 14.0,             // heavy mass (kg equivalent)
        momentOfInertiaFactor: 0.5, // I = 0.5 * m * r^2 for solid sphere
        angularDamping: 0.985,  // rotational damping
        maxSpeed: 2200          // terminal velocity px/s
    },

    arm: {
        minReach: 100,           // fully retracted telescoping piston length (px)
        maxReach: 200,          // fully extended telescoping piston length (px)
        handRadius: 10,         // collision radius of the mechanical claw tip
        stiffness: 150.0,       // spring/hydraulic force multiplier for Getting Over It leverage
        damping: 18.5,          // hydraulic velocity damping to prevent oscillation
        maxPushForce: 48000,    // maximum hydraulic actuator force
        groundGripFriction: 0.94, // lateral grip when claw is planted on concrete
        slideThresholdForce: 19000, // lateral force needed to make the planted claw scrape/skid
        recoilTransfer: 0.92,   // how much force transfers directly into launching the wrecking ball
        mouseFollowSpeed: 28.0  // how snappy the target cursor tracks the mouse
    },

    feedback: {
        slamVelocityThreshold: 240,  // minimum impact speed to trigger concrete shockwave & sparks
        scrapeVelocityThreshold: 75, // minimum lateral speed while planted to emit concrete dust/sparks
        cameraShakeMultiplier: 0.014,
        maxCameraShake: 12
    },

    fracture: {
        enabled: true,
        ballScarThreshold: 260,      // minimum ball-vs-block impact speed (px/s) to leave a localized scar
        ballFullScarSpeed: 1650,     // ball impact speed (px/s) that deals maximum single-hit scar damage
        groundScarThreshold: 580,    // minimum block-vs-ground impact speed (px/s) to leave a localized scar
        groundFullScarSpeed: 2200,   // ground impact speed (px/s) that deals maximum single-hit scar damage
        minHitDamage: 0.24,          // scar damage (0..1) from a light threshold hit (~4 hits to pop a shard)
        maxHitDamage: 1.05,          // scar damage (0..1) from a massive full-force slam (can break off shards immediately)
        scarMergeRadius: 48,         // distance (px) within which repeated hits accumulate into the same scar
        maxScarsPerBlock: 8,         // max simultaneous persistent impact scars rendered on a block
        baseScarRadius: 20,          // initial visual radius (px) of a fresh impact scar
        maxScarRadius: 42,           // visual radius (px) of a heavily cracked scar about to chip off
        biteWidthMin: 34,            // minimum half-width (px) of the random carved bite shape
        biteWidthMax: 60,            // maximum half-width (px) of the random carved bite shape
        biteDepthMin: 34,            // minimum inward depth (px) of the random carved bite shape
        biteDepthMax: 64,            // maximum inward depth (px) of the random carved bite shape
        minShardsPerBreak: 1,        // shards carved out on a normal / light break
        maxShardsPerBreak: 4,        // max shards carved out on a hard impact break
        multiShardIntensityThreshold: 0.35, // normalized impact intensity (0..1) above which multiple shards are taken
        chipDepthMin: 26,            // fallback minimum cleavage depth (px)
        chipDepthMax: 52,            // fallback maximum cleavage depth (px)
        minFractureArea: 3200,       // minimum polygon area (px^2) required to keep chipping shards off
        minPieceArea: 220,           // discard microscopic slivers smaller than this (px^2)
        minPieceMass: 0.30,          // minimum mass (kg) for tiny stone shards
        scarCooldown: 0.10,          // brief cooldown (s) between scar hits on the same block
        fractureCooldown: 0.26,      // seconds before newly chipped pieces can chip again
        ejectionSpeedScale: 0.32,    // outward pop speed multiplier for the chipped-off shard
        ejectionSpinScale: 4.8,      // angular tumble impulse for the chipped-off shard
        ballBounceDampingOnBreak: 0.55, // slight bounce damping when a shard pops off
        maxPiecesInRoom: 84          // safety cap on total block + shard bodies in the room
    },

    dust: {
        pulverizeMaxArea: 5600,      // small shards at or below this area (px^2) pulverize into dust when hit
        pulverizeBallThreshold: 220, // ball impact speed (px/s) needed to crush a small shard into dust
        pulverizeGroundThreshold: 440, // ground impact speed (px/s) needed to crush a small shard into dust
        areaPerParticle: 185,        // px^2 of stone per viscous dust particle (~216 particles per full 200x200 cube)
        minParticlesPerShard: 6,     // minimum dust blobs spawned from any destroyed small shard
        maxParticlesPerShard: 34,    // cap per single crushed shard
        maxTotalParticles: 460,      // performance cap for active dust fluid particles in the room
        particleRadius: 6.5,         // visual/collision radius (px) of a dust blob
        interactionRadius: 18.0,     // SPH neighbor interaction radius (px)
        restDensity: 1.85,           // target packing density for pressure solver
        pressureStiffness: 620.0,    // soft incompressibility stiffness so dust piles & slumps
        viscosity: 0.42,             // high viscosity blending (thick wet-sand / stone slurry feel)
        cohesion: 18.0,              // gentle clumping cohesion between nearby dust blobs
        floorFriction: 0.84,         // heavy ground drag so dust mounds hold shape
        ballPushStrength: 0.85       // how much the rolling wrecking ball pushes/splashes dust
    },

    vacuum: {
        suctionRange: 210,           // max reach (px) of the vacuum suction cone from nozzle tip
        suctionConeCos: 0.45,        // cos(halfAngle) of intake cone (~63 deg half-angle)
        suctionForce: 3400,          // inward acceleration (px/s^2) pulling dust toward nozzle
        captureRadius: 28,           // distance (px) from nozzle tip where dust is sucked into ball storage
        storageCapacityArea: 40000   // storage capacity in stone area (px^2); 40000 = 1 full 200x200 cube ($10)
    },

    sellZone: {
        width: 240,                  // width (px) of the extraction zone extending right from left wall
        height: 250,                 // height (px) of the extraction zone above the ground
        drainAreaPerSecond: 24000    // how fast (px^2/s) the left wall sucks stored dust out of the ball
    }
};
