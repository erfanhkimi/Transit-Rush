import Phaser from 'phaser';

/**
 * Generates all textures programmatically so the game works without
 * any external asset files.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super({ key: 'PreloadScene' });
  }

  create(): void {
    const draw = (key: string, w: number, h: number, paint: (g: Phaser.GameObjects.Graphics) => void) => {
      const g = this.make.graphics({ x: 0, y: 0 });
      paint(g);
      g.generateTexture(key, w, h);
      g.destroy();
    };

    // ── Ground tile — dark navy with subtle grid lines ──────────────────────
    draw('ground', 32, 32, g => {
      g.fillStyle(0x141b2d).fillRect(0, 0, 32, 32);
      g.fillStyle(0x1a2240, 0.6).fillRect(0, 0, 1, 32).fillRect(0, 0, 32, 1);
    });

    // ── Road tile — asphalt with centre dashes ──────────────────────────────
    draw('road', 32, 32, g => {
      g.fillStyle(0x1e2235).fillRect(0, 0, 32, 32);
      // subtle lane texture
      g.fillStyle(0x252b42, 0.8).fillRect(0, 10, 32, 1).fillRect(0, 21, 32, 1);
    });

    // ── Sidewalk tile ───────────────────────────────────────────────────────
    draw('sidewalk', 32, 32, g => {
      g.fillStyle(0x2d344f).fillRect(0, 0, 32, 32);
      g.fillStyle(0x374060, 0.5).fillRect(4, 4, 24, 24);
      g.fillStyle(0x222844, 0.8).fillRect(0, 0, 1, 32).fillRect(31, 0, 1, 32);
    });

    // ── Buildings ───────────────────────────────────────────────────────────
    draw('building', 64, 64, g => {
      // Base
      g.fillStyle(0x1e2b52).fillRoundedRect(0, 0, 64, 64, 4);
      // Facade top band
      g.fillStyle(0x2a3a6e).fillRect(0, 0, 64, 10);
      // Windows grid
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          const wx = 8 + col * 18, wy = 16 + row * 15;
          const lit = (row + col) % 3 !== 0;
          g.fillStyle(lit ? 0xffd166 : 0x0d1428).fillRect(wx, wy, 10, 8);
          if (lit) g.fillStyle(0xffe4a0, 0.3).fillRect(wx, wy, 10, 3);
        }
      }
      // Edge highlight
      g.lineStyle(1, 0x3d4f8a, 0.8);
      g.strokeRoundedRect(0, 0, 64, 64, 4);
    });

    draw('building_lg', 96, 96, g => {
      g.fillStyle(0x172345).fillRoundedRect(0, 0, 96, 96, 4);
      g.fillStyle(0x243570).fillRect(0, 0, 96, 14);
      // Taller building — more windows
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 4; col++) {
          const wx = 8 + col * 20, wy = 20 + row * 14;
          const lit = Math.random() > 0.25;
          g.fillStyle(lit ? 0xffd166 : 0x0d1428).fillRect(wx, wy, 12, 8);
          if (lit) g.fillStyle(0xffe4a0, 0.3).fillRect(wx, wy, 12, 3);
        }
      }
      g.lineStyle(1, 0x3d4f8a, 0.8);
      g.strokeRoundedRect(0, 0, 96, 96, 4);
    });

    // ── Player — person shape ───────────────────────────────────────────────
    draw('player', 20, 28, g => {
      // Shadow
      g.fillStyle(0x000000, 0.25).fillEllipse(10, 27, 16, 5);
      // Body (jacket)
      g.fillStyle(0x2563eb).fillRoundedRect(3, 13, 14, 12, 3);
      // Legs
      g.fillStyle(0x1e3a5f).fillRect(4, 22, 5, 6).fillRect(11, 22, 5, 6);
      // Head
      g.fillStyle(0xfcd5a0).fillCircle(10, 9, 6);
      // Hair
      g.fillStyle(0x3b1f0a).fillRoundedRect(4, 3, 12, 5, 2);
      // Eyes
      g.fillStyle(0x1a1a1a).fillCircle(8, 9, 1).fillCircle(12, 9, 1);
      // Bag / backpack
      g.fillStyle(0xff8a3d).fillRoundedRect(14, 14, 5, 8, 2);
    });

    // ── Train station — platform with rails ─────────────────────────────────
    draw('train_stop', 56, 56, g => {
      // Rail tracks (2 rails + sleepers)
      g.fillStyle(0x4a5568).fillRect(2, 38, 52, 4);   // platform edge
      g.fillStyle(0x718096).fillRect(10, 42, 36, 3);  // rail left
      g.fillStyle(0x718096).fillRect(10, 48, 36, 3);  // rail right
      // Sleepers between rails
      for (let i = 10; i < 46; i += 7) {
        g.fillStyle(0x5a3e28).fillRect(i, 41, 5, 11);
      }
      // Station building
      g.fillStyle(0xff4d6d).fillRoundedRect(8, 2, 40, 36, 6);
      // Roof
      g.fillStyle(0xcc1f42).fillRoundedRect(8, 2, 40, 10, 6);
      // Windows
      g.fillStyle(0xffd6e0).fillRoundedRect(12, 15, 12, 10, 2);
      g.fillStyle(0xffd6e0).fillRoundedRect(32, 15, 12, 10, 2);
      // Door
      g.fillStyle(0x8b1a30).fillRoundedRect(21, 22, 14, 16, 2);
      // Train icon on roof
      g.fillStyle(0xffffff).fillRoundedRect(16, 4, 24, 6, 2);
      g.fillStyle(0xff4d6d).fillRect(18, 5, 8, 4).fillRect(30, 5, 8, 4);
      // Platform pillars
      g.fillStyle(0xcc1f42).fillRect(10, 36, 4, 6).fillRect(42, 36, 4, 6);
    });

    // ── Bus stop — shelter with bus indicator ───────────────────────────────
    draw('bus_stop', 40, 48, g => {
      // Post
      g.fillStyle(0xff8a3d).fillRect(18, 8, 4, 36);
      // Shelter roof
      g.fillStyle(0xff8a3d).fillRoundedRect(4, 6, 32, 6, 3);
      g.fillStyle(0xffa060, 0.5).fillRoundedRect(4, 6, 32, 3, 3);
      // Sign board
      g.fillStyle(0xffffff).fillRoundedRect(6, 12, 28, 18, 3);
      g.fillStyle(0xff8a3d).fillRoundedRect(8, 14, 24, 14, 2);
      // Bus icon on sign
      g.fillStyle(0xffffff).fillRoundedRect(10, 16, 20, 10, 2);
      g.fillStyle(0xff8a3d).fillRect(12, 18, 6, 6).fillRect(22, 18, 6, 6);
      g.fillStyle(0xffffff).fillCircle(14, 25, 2).fillCircle(26, 25, 2);
      // Bench
      g.fillStyle(0x8b6914).fillRoundedRect(6, 36, 28, 5, 2);
      g.fillStyle(0x6b4f10).fillRect(8, 41, 4, 4).fillRect(28, 41, 4, 4);
    });

    // ── Destination flag ────────────────────────────────────────────────────
    draw('destination', 44, 44, g => {
      // Glow
      g.fillStyle(0xffd166, 0.15).fillCircle(22, 22, 22);
      g.fillStyle(0xffd166, 0.1).fillCircle(22, 22, 16);
      // Pole
      g.fillStyle(0xd4a800).fillRect(19, 6, 3, 34);
      // Flag
      g.fillStyle(0xffd166).fillTriangle(22, 6, 38, 13, 22, 20);
      g.fillStyle(0x0b1026).fillTriangle(25, 9, 35, 13, 25, 17);
      // Base
      g.fillStyle(0xd4a800).fillEllipse(20, 40, 14, 5);
    });

    // ── Crowd dot ───────────────────────────────────────────────────────────
    draw('crowd', 18, 22, g => {
      g.fillStyle(0x000000, 0.2).fillEllipse(9, 21, 14, 4);
      g.fillStyle(0xfcd5a0).fillCircle(9, 5, 4);
      g.fillStyle(0x9b59b6).fillRoundedRect(4, 9, 10, 10, 3);
      g.fillStyle(0x1e3a5f).fillRect(4, 17, 4, 5).fillRect(10, 17, 4, 5);
    });

    // ── Bus vehicle (shown during bus travel) ───────────────────────────────
    draw('bus_vehicle', 48, 24, g => {
      // Body
      g.fillStyle(0xff8a3d).fillRoundedRect(0, 2, 48, 20, 4);
      // Roof detail
      g.fillStyle(0xcc5500).fillRoundedRect(2, 2, 44, 6, 4);
      // Windows
      for (let i = 0; i < 4; i++) {
        g.fillStyle(0xddeeff, 0.9).fillRoundedRect(6 + i * 10, 7, 8, 7, 1);
      }
      // Front/back
      g.fillStyle(0xffff99, 0.9).fillRect(1, 5, 3, 7);   // headlight
      g.fillStyle(0xff4444, 0.9).fillRect(44, 5, 3, 7);  // taillight
      // Wheels
      g.fillStyle(0x222222).fillCircle(10, 22, 4).fillCircle(38, 22, 4);
      g.fillStyle(0x888888).fillCircle(10, 22, 2).fillCircle(38, 22, 2);
      // Door
      g.fillStyle(0xcc5500).fillRect(36, 8, 2, 11);
    });

    // ── Train vehicle (shown during train travel) ───────────────────────────
    draw('train_vehicle', 64, 24, g => {
      // Body
      g.fillStyle(0x4d7cff).fillRoundedRect(0, 2, 64, 20, 4);
      // Roof stripe
      g.fillStyle(0x2a4acc).fillRoundedRect(2, 2, 60, 7, 4);
      // Windows
      for (let i = 0; i < 5; i++) {
        g.fillStyle(0xddeeff, 0.9).fillRoundedRect(5 + i * 11, 7, 9, 8, 1);
      }
      // Front nose
      g.fillStyle(0x1a3080).fillRoundedRect(0, 4, 8, 16, 3);
      g.fillStyle(0xffff99, 0.9).fillRect(1, 7, 4, 5);  // headlight
      // Rails beneath (decorative)
      g.fillStyle(0x888888).fillRect(4, 22, 56, 2);
      // Wheels
      g.fillStyle(0x333333).fillRect(8, 20, 8, 4).fillRect(24, 20, 8, 4)
        .fillRect(40, 20, 8, 4).fillRect(52, 20, 8, 4);
    });

    // ── Car (traffic) ───────────────────────────────────────────────────────
    draw('car_h', 32, 16, g => {
      // Body
      g.fillStyle(0x38e8ff).fillRoundedRect(0, 2, 32, 12, 3);
      // Cabin
      g.fillStyle(0x1ab8cc).fillRoundedRect(6, 2, 20, 7, 3);
      // Windscreens
      g.fillStyle(0xddeeff, 0.85).fillRoundedRect(7, 3, 8, 5, 1);
      g.fillStyle(0xddeeff, 0.85).fillRoundedRect(17, 3, 8, 5, 1);
      // Lights
      g.fillStyle(0xffff99).fillRect(0, 5, 2, 3);
      g.fillStyle(0xff4444).fillRect(30, 5, 2, 3);
      // Wheels
      g.fillStyle(0x222222).fillCircle(7, 14, 3).fillCircle(25, 14, 3);
      g.fillStyle(0x888888).fillCircle(7, 14, 1.5).fillCircle(25, 14, 1.5);
    });

    this.scene.start('GameScene');
  }
}
