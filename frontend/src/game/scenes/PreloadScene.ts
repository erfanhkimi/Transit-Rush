import Phaser from 'phaser';

export class PreloadScene extends Phaser.Scene {
  constructor() { super({ key: 'PreloadScene' }); }

  create(): void {
    const draw = (key: string, w: number, h: number, fn: (g: Phaser.GameObjects.Graphics) => void) => {
      const g = this.make.graphics({ x: 0, y: 0 });
      fn(g);
      g.generateTexture(key, w, h);
      g.destroy();
    };

    // ── Ground — rich dark city block ───────────────────────────────────────
    draw('ground', 48, 48, g => {
      g.fillStyle(0x0f1623).fillRect(0, 0, 48, 48);
      g.fillStyle(0x151e30, 1).fillRect(0, 0, 48, 1).fillRect(0, 0, 1, 48);
      g.fillStyle(0x1a2540, 0.4).fillRect(2, 2, 44, 44);
    });

    // ── Road — wide asphalt with centre lane markings ───────────────────────
    draw('road', 48, 48, g => {
      g.fillStyle(0x1a1e2e).fillRect(0, 0, 48, 48);
      // subtle texture stripes
      g.fillStyle(0x222638, 0.6).fillRect(0, 16, 48, 1).fillRect(0, 32, 48, 1);
      g.fillStyle(0x2a2f45, 0.3).fillRect(0, 0, 1, 48).fillRect(47, 0, 1, 48);
    });

    // ── Road markings — dashed centre line ─────────────────────────────────
    draw('road_dash', 20, 4, g => {
      g.fillStyle(0xffd166, 0.75).fillRect(0, 1, 14, 2);
    });

    // ── Sidewalk — paving stone pattern ────────────────────────────────────
    draw('sidewalk', 48, 24, g => {
      g.fillStyle(0x2a3250).fillRect(0, 0, 48, 24);
      g.fillStyle(0x303859, 0.7).fillRect(0, 0, 23, 11).fillRect(25, 13, 23, 11);
      g.fillStyle(0x222844, 0.9).fillRect(0, 11, 48, 2).fillRect(24, 0, 1, 24);
      g.fillStyle(0x3a4268, 0.3).fillRect(1, 1, 22, 10).fillRect(26, 14, 22, 9);
    });

    // ── Intersection overlay — zebra crossing marks ─────────────────────────
    draw('crossing', 32, 8, g => {
      g.fillStyle(0xffffff, 0.18).fillRect(0, 0, 8, 8);
      g.fillStyle(0xffffff, 0.18).fillRect(16, 0, 8, 8);
    });

    // ── Street light ────────────────────────────────────────────────────────
    draw('streetlight', 10, 32, g => {
      g.fillStyle(0x3d4a6a).fillRect(4, 8, 2, 24);
      g.fillStyle(0x4a5880).fillRoundedRect(2, 6, 7, 5, 2);
      g.fillStyle(0xffd166, 0.9).fillCircle(5, 7, 3);
      g.fillStyle(0xffd166, 0.3).fillCircle(5, 7, 5);
    });

    // ── Tree ────────────────────────────────────────────────────────────────
    draw('tree', 20, 24, g => {
      g.fillStyle(0x4a3010).fillRect(9, 16, 2, 8);
      g.fillStyle(0x1a6b3c).fillCircle(10, 11, 9);
      g.fillStyle(0x1f8a4c).fillCircle(8, 9, 6);
      g.fillStyle(0x25a558).fillCircle(12, 8, 5);
      g.fillStyle(0x2ecc71, 0.4).fillCircle(10, 7, 4);
    });

    // ── Building variants ───────────────────────────────────────────────────
    // Small building
    draw('building', 72, 72, g => {
      g.fillStyle(0x1a2648).fillRoundedRect(0, 0, 72, 72, 5);
      g.fillStyle(0x243570).fillRect(0, 0, 72, 12);
      g.fillStyle(0x2d4080, 0.6).fillRect(2, 12, 68, 2);
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 3; col++) {
          const wx = 8 + col * 20, wy = 18 + row * 13;
          const lit = (row * 3 + col) % 4 !== 0;
          g.fillStyle(lit ? 0xffd166 : 0x0a0f1e).fillRoundedRect(wx, wy, 12, 9, 1);
          if (lit) { g.fillStyle(0xffe9a0, 0.5).fillRect(wx, wy, 12, 3); }
        }
      }
      g.lineStyle(1, 0x2d4080, 1); g.strokeRoundedRect(0, 0, 72, 72, 5);
    });

    // Medium building — glass tower
    draw('building_lg', 96, 108, g => {
      g.fillStyle(0x14203c).fillRoundedRect(0, 0, 96, 108, 5);
      g.fillStyle(0x1e3060).fillRect(0, 0, 96, 16);
      g.fillStyle(0x243880, 0.5).fillRect(2, 16, 92, 2);
      // Antenna
      g.fillStyle(0x4a5880).fillRect(46, 0, 4, 10);
      g.fillStyle(0xff4d6d).fillCircle(48, 2, 2);
      for (let row = 0; row < 6; row++) {
        for (let col = 0; col < 4; col++) {
          const wx = 8 + col * 20, wy = 22 + row * 14;
          const lit = Math.sin(row * 2.1 + col * 1.3) > -0.4;
          g.fillStyle(lit ? 0x38e8ff : 0x0a0f1e, lit ? 0.85 : 1).fillRoundedRect(wx, wy, 14, 10, 1);
          if (lit) g.fillStyle(0x80f0ff, 0.3).fillRect(wx, wy, 14, 3);
        }
      }
      g.lineStyle(1, 0x2d4a90, 1); g.strokeRoundedRect(0, 0, 96, 108, 5);
    });

    // Squat wide building — shopping/office
    draw('building_wide', 112, 64, g => {
      g.fillStyle(0x1e2d50).fillRoundedRect(0, 0, 112, 64, 5);
      g.fillStyle(0x28408a).fillRect(0, 0, 112, 14);
      g.fillStyle(0xff8a3d, 0.9).fillRect(0, 0, 112, 5);
      for (let col = 0; col < 5; col++) {
        const wx = 10 + col * 20;
        g.fillStyle(0xffd6b0, 0.9).fillRoundedRect(wx, 18, 14, 36, 2);
        g.fillStyle(0xffa060, 0.3).fillRect(wx, 18, 14, 8);
      }
      g.lineStyle(1, 0x3550a0, 1); g.strokeRoundedRect(0, 0, 112, 64, 5);
    });

    // ── Player ──────────────────────────────────────────────────────────────
    draw('player', 22, 30, g => {
      // Shadow
      g.fillStyle(0x000000, 0.3).fillEllipse(11, 29, 18, 5);
      // Legs
      g.fillStyle(0x1a2f50).fillRoundedRect(4, 21, 6, 8, 2).fillRoundedRect(12, 21, 6, 8, 2);
      // Shoes
      g.fillStyle(0x0a0f1e).fillRoundedRect(3, 27, 7, 3, 1).fillRoundedRect(12, 27, 7, 3, 1);
      // Body — jacket
      g.fillStyle(0x2563eb).fillRoundedRect(3, 12, 16, 11, 3);
      g.fillStyle(0x1a4acc).fillRect(3, 12, 16, 4);
      // Backpack
      g.fillStyle(0xff8a3d).fillRoundedRect(16, 13, 6, 9, 2);
      g.fillStyle(0xcc5500).fillRoundedRect(17, 15, 4, 5, 1);
      // Head
      g.fillStyle(0xfcd5a0).fillCircle(11, 8, 7);
      // Hair
      g.fillStyle(0x2d1500).fillRoundedRect(4, 2, 14, 7, 3);
      // Face
      g.fillStyle(0x1a1a1a).fillCircle(9, 8, 1.2).fillCircle(13, 8, 1.2);
      g.fillStyle(0xd4956a).fillRect(10, 11, 3, 1);
    });

    // ── Train station ───────────────────────────────────────────────────────
    draw('train_stop', 72, 72, g => {
      // Ground platform
      g.fillStyle(0x2a3252).fillRoundedRect(2, 50, 68, 20, 3);
      // Rail tracks
      g.fillStyle(0x8896aa).fillRect(12, 55, 48, 3);
      g.fillStyle(0x8896aa).fillRect(12, 63, 48, 3);
      // Sleepers
      for (let i = 12; i < 60; i += 8) g.fillStyle(0x6b4a2a).fillRect(i, 54, 5, 13);
      // Canopy roof
      g.fillStyle(0xcc1f42).fillRoundedRect(4, 6, 64, 10, 4);
      g.fillStyle(0xff4d6d, 0.5).fillRect(4, 6, 64, 4);
      // Support columns
      g.fillStyle(0xcc1f42).fillRect(8, 16, 5, 34).fillRect(59, 16, 5, 34);
      // Platform canopy
      g.fillStyle(0x991630).fillRect(4, 15, 64, 5);
      // Station building body
      g.fillStyle(0xe8355a).fillRoundedRect(16, 16, 40, 34, 4);
      g.fillStyle(0xff6080, 0.4).fillRect(16, 16, 40, 8);
      // Windows
      g.fillStyle(0xffd6e0, 0.9).fillRoundedRect(20, 25, 14, 11, 2);
      g.fillStyle(0xffd6e0, 0.9).fillRoundedRect(38, 25, 14, 11, 2);
      g.fillStyle(0xff9ab0, 0.3).fillRect(20, 25, 14, 4);
      g.fillStyle(0xff9ab0, 0.3).fillRect(38, 25, 14, 4);
      // Door
      g.fillStyle(0x8b1a30).fillRoundedRect(27, 36, 18, 14, 2);
      g.fillStyle(0xffd6e0, 0.4).fillRect(28, 37, 7, 12);
      // Sign
      g.fillStyle(0xffffff).fillRoundedRect(22, 17, 28, 7, 2);
      g.fillStyle(0xff4d6d).fillRoundedRect(23, 18, 26, 5, 1);
    });

    // ── Bus stop ────────────────────────────────────────────────────────────
    draw('bus_stop', 48, 60, g => {
      // Post
      g.fillStyle(0x44546a).fillRect(22, 12, 4, 44);
      // Shelter roof
      g.fillStyle(0xff8a3d).fillRoundedRect(4, 8, 40, 8, 4);
      g.fillStyle(0xffaa66, 0.6).fillRect(4, 8, 40, 4);
      // Shelter back wall
      g.fillStyle(0x1e2d50, 0.7).fillRoundedRect(4, 16, 8, 24, 2);
      // Sign board
      g.fillStyle(0xffffff).fillRoundedRect(6, 16, 36, 22, 3);
      g.fillStyle(0xff8a3d).fillRoundedRect(8, 18, 32, 18, 2);
      // Bus silhouette on sign
      g.fillStyle(0xffffff).fillRoundedRect(10, 20, 28, 14, 3);
      g.fillStyle(0xff8a3d).fillRoundedRect(12, 22, 8, 8, 1);
      g.fillStyle(0xff8a3d).fillRoundedRect(22, 22, 8, 8, 1);
      g.fillStyle(0xff8a3d).fillCircle(14, 31, 2.5);
      g.fillStyle(0xff8a3d).fillCircle(26, 31, 2.5);
      // Bench
      g.fillStyle(0x8b6914).fillRoundedRect(6, 42, 36, 6, 2);
      g.fillStyle(0x6b4f10).fillRect(8, 48, 4, 6).fillRect(34, 48, 4, 6);
    });

    // ── Destination marker ──────────────────────────────────────────────────
    draw('destination', 48, 52, g => {
      // Outer glow rings
      g.fillStyle(0xffd166, 0.08).fillCircle(24, 24, 24);
      g.fillStyle(0xffd166, 0.12).fillCircle(24, 24, 18);
      g.fillStyle(0xffd166, 0.18).fillCircle(24, 24, 12);
      // Pole
      g.fillStyle(0xb8900a).fillRect(21, 10, 4, 38);
      g.fillStyle(0xd4a800, 0.8).fillRect(22, 10, 2, 38);
      // Flag
      g.fillStyle(0xffd166).fillTriangle(25, 10, 46, 18, 25, 26);
      g.fillStyle(0xffb800).fillTriangle(25, 12, 44, 18, 25, 24);
      g.fillStyle(0x0b1026, 0.6).fillTriangle(28, 13, 42, 18, 28, 23);
      // Base
      g.fillStyle(0xb8900a).fillEllipse(23, 48, 16, 6);
    });

    // ── Crowd ───────────────────────────────────────────────────────────────
    draw('crowd', 16, 22, g => {
      g.fillStyle(0x000000, 0.2).fillEllipse(8, 21, 12, 4);
      g.fillStyle(0xfcd5a0).fillCircle(8, 5, 4);
      const bodyColors = [0x9b59b6, 0x2563eb, 0xe74c3c, 0x27ae60];
      g.fillStyle(bodyColors[Math.floor(Math.random() * 4)]).fillRoundedRect(3, 9, 10, 10, 2);
      g.fillStyle(0x1e3a5f).fillRect(3, 17, 4, 5).fillRect(9, 17, 4, 5);
    });

    // ── Bus vehicle (travel sprite) ─────────────────────────────────────────
    draw('bus_vehicle', 56, 26, g => {
      // Body
      g.fillStyle(0xff8a3d).fillRoundedRect(2, 2, 52, 22, 5);
      // Roof
      g.fillStyle(0xcc5500).fillRoundedRect(2, 2, 52, 8, 5);
      g.fillStyle(0xff9e55, 0.5).fillRect(4, 2, 48, 3);
      // Windows
      for (let i = 0; i < 4; i++) {
        g.fillStyle(0xddeeff, 0.9).fillRoundedRect(6 + i * 11, 8, 9, 8, 1);
        g.fillStyle(0xeef5ff, 0.4).fillRect(6 + i * 11, 8, 9, 3);
      }
      // Headlights / taillights
      g.fillStyle(0xffff99, 0.95).fillRoundedRect(2, 7, 4, 6, 1);
      g.fillStyle(0xff3333, 0.9).fillRoundedRect(50, 7, 4, 6, 1);
      // Undercarriage
      g.fillStyle(0x331500).fillRect(4, 22, 48, 4);
      // Wheels
      g.fillStyle(0x1a1a1a).fillCircle(12, 25, 4).fillCircle(44, 25, 4);
      g.fillStyle(0x777777).fillCircle(12, 25, 2).fillCircle(44, 25, 2);
      // Door line
      g.lineStyle(1, 0xcc5500, 0.8); g.strokeRect(42, 9, 2, 12);
    });

    // ── Train vehicle (travel sprite) ───────────────────────────────────────
    draw('train_vehicle', 80, 26, g => {
      // Body
      g.fillStyle(0x4d7cff).fillRoundedRect(0, 2, 80, 22, 5);
      // Roof stripe
      g.fillStyle(0x2a4acc).fillRoundedRect(2, 2, 76, 8, 5);
      g.fillStyle(0x6090ff, 0.5).fillRect(4, 2, 72, 3);
      // Windows
      for (let i = 0; i < 6; i++) {
        g.fillStyle(0xddeeff, 0.9).fillRoundedRect(6 + i * 12, 8, 10, 9, 1);
        g.fillStyle(0xeef5ff, 0.4).fillRect(6 + i * 12, 8, 10, 3);
      }
      // Nose cone
      g.fillStyle(0x1a3a99).fillRoundedRect(0, 4, 10, 18, 4);
      g.fillStyle(0xffff99, 0.95).fillRoundedRect(1, 7, 5, 6, 1);
      // Rails decoration
      g.fillStyle(0x9aa0b0).fillRect(5, 24, 70, 2);
      // Bogies
      for (let i = 0; i < 4; i++) {
        g.fillStyle(0x222222).fillRect(10 + i * 18, 22, 10, 4);
        g.fillStyle(0x555555).fillRect(11 + i * 18, 23, 8, 2);
      }
    });

    // ── Car (traffic) ───────────────────────────────────────────────────────
    draw('car_h', 36, 18, g => {
      // Shadow
      g.fillStyle(0x000000, 0.2).fillEllipse(18, 17, 32, 6);
      // Body
      g.fillStyle(0x38e8ff).fillRoundedRect(2, 4, 32, 12, 4);
      // Roof cabin
      g.fillStyle(0x1ab8cc).fillRoundedRect(8, 2, 20, 9, 4);
      // Windscreens
      g.fillStyle(0xddeeff, 0.88).fillRoundedRect(9, 3, 8, 7, 1);
      g.fillStyle(0xddeeff, 0.88).fillRoundedRect(19, 3, 8, 7, 1);
      // Headlights/taillights
      g.fillStyle(0xffff99).fillRoundedRect(2, 7, 3, 4, 1);
      g.fillStyle(0xff3333).fillRoundedRect(31, 7, 3, 4, 1);
      // Wheels
      g.fillStyle(0x1a1a1a).fillCircle(9, 16, 4).fillCircle(27, 16, 4);
      g.fillStyle(0x777777).fillCircle(9, 16, 2).fillCircle(27, 16, 2);
    });

    this.scene.start('GameScene');
  }
}
