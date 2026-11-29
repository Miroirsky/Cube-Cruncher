# Cube Cruncher — Project Guidelines & Architecture

This document defines the core rules, structure, and development philosophy for **Cube Cruncher**, an incremental game project.

## 1. Modularity & Expandability
- **Separate Scripts & Styles per Feature:** Whenever a new functionality or feature is added, implement its logic in a dedicated script and its styling in a separate stylesheet. Avoid monolithic files so the project remains clean, decoupled, and easily expandable.

## 2. Incremental Game Balance (`Values` Folder)
- **Centralized Game Values:** Because this is an incremental game, all tunable parameters and accessible state values must be stored in the `Values` folder.
- Include anything that may need to be tweaked, inspected, or balanced, such as:
  - Shop prices & cost scaling
  - Money / currency earned & production rates
  - Upgrades, multipliers, and unlocks
  - All other core gameplay numbers and progression values

## 3. UI & Visual Styling
- **Ask Questions Early & Often:** Do not guess or assume visual direction. Ask plenty of questions regarding layout, color palettes, animations, typography, and overall style preferences before and during implementation.
- **No Unrequested or Useless UI:** Never add UI elements that were not explicitly asked for, especially clutter or useless information for the player (e.g., extra debug stats, unnecessary counters, or unrequested panels).

## 4. Shaders & Visual Effects
- **Shader-Ready Architecture:** Expect heavy use of shaders across many parts of the game (backgrounds, cube effects, UI accents, feedback animations). Keep rendering pipelines, materials, and visual components structured so shaders can be integrated and iterated on smoothly.

## 5. Code Architecture & Best Practices
- **Research-Driven Architecture:** Always research and apply the best possible code architecture patterns for incremental games and the target engine/framework (e.g., clean separation of data/state from presentation, event-driven updates, scalable tick/update loops, and modular upgrade systems).
