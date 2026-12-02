![Kiro Paper Cut Kit Banner](xmedia/banner.webp)

# Kiro Craft Pattern Kit

**A reusable geometry engine for building digital-to-physical craft applications with Kiro.**

Creating a design on screen is easy. Turning that design into something you can physically cut, fold, or carve is much harder.

Kiro Craft Pattern Kit provides the geometry engine behind these experiences.

Its TypeScript core handles polygon operations, material-aware cutting, surface scraping, folding transformations, and accurate printable pattern generation.

Developers can focus on building the editor and user experience instead of implementing the underlying geometry algorithms.

### What can you build?

**1. Papel Picado Studio**

Create traditional paper-cut designs using a fold, cut, and unfold workflow. Draw directly onto folded paper and reveal symmetrical patterns. Export designs as printable SVG files.

**2. Pumpkin Carving Studio**

Design custom pumpkin carvings directly on an interactive pumpkin preview. Distinguish between cuts that remove material and scrapes that create translucent surfaces. Illuminate the result and export a life-size carving template.

### The Engine

The reusable TypeScript library provides:

- **Cutting:** Polygon operations that turn strokes into actual cutouts.
- **Scraping:** Surface modifications that preserve the underlying shape.
- **Folding:** Geometric transformations for symmetrical designs.
- **Pattern generation:** Convert interactive designs into printable SVG and PDF files.
- **Print layout:** Tile patterns across A4 or Letter pages while preserving physical scale.

### Built with Kiro

Kiro drives the development workflow through specifications, steering documents, automated hooks, and documentation-assisted implementation.

New geometry operations can be developed and integrated consistently across the engine, its applications, and its tests.

### The goal

Make it easier for developers to build applications that turn digital creativity into something people can create with their own hands.