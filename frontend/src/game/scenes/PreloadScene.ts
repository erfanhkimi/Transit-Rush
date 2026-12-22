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
    const box = (key: string, w: number, h: number, c: number, mark: (g: Phaser.GameObjects.Graphics) => void) =>
      draw(key, w, h, g => { g.fillStyle(c).fillRoundedRect(0, 0, w, h, 7); mark(g); });

    draw('ground', 32, 32, g => g.fillStyle(0x17213f).fillRect(0, 0, 32, 32).fillStyle(0x222f55).fillRect(1, 1, 14, 14).fillRect(17, 17, 14, 14));
    draw('road', 32, 32, g => g.fillStyle(0x2b2f42).fillRect(0, 0, 32, 32).fillStyle(0x363b52).fillRect(7, 9, 2, 2).fillRect(22, 24, 2, 2));
    draw('sidewalk', 32, 32, g => g.fillStyle(0x7b84a8).fillRect(0, 0, 32, 32).fillStyle(0x5c6486).fillRect(0, 0, 1, 32));
    ([['building', 64], ['building_lg', 96]] as const).forEach(([key, n]) => box(key, n, n, 0x333d72, g => {
      g.fillStyle(0x4a569a).fillRect(4, 4, n - 8, 8);
      for (let y = 20; y < n - 10; y += 16)
        for (let x = 10; x < n - 12; x += 18) g.fillStyle((x + y) % 5 ? 0xffd166 : 0x1a2147).fillRect(x, y, 9, 8);
    }));
    box('player', 20, 28, 0x38e8ff, g => g.fillStyle(0xffe0bd).fillCircle(10, 8, 6).fillStyle(0x0b1026).fillRect(4, 17, 12, 7));
    box('train_stop', 48, 48, 0xff4d6d, g => g.fillStyle(0xffffff).fillRoundedRect(12, 8, 24, 30, 6).fillStyle(0x0b1026).fillRect(16, 13, 16, 10).fillCircle(18, 31, 3).fillCircle(30, 31, 3));
    box('bus_stop', 32, 40, 0xff8a3d, g => g.fillStyle(0xffffff).fillRoundedRect(5, 8, 22, 22, 4).fillStyle(0x0b1026).fillRect(8, 12, 16, 8).fillCircle(10, 31, 3).fillCircle(22, 31, 3));
    box('destination', 40, 40, 0xffd166, g => g.fillStyle(0x0b1026).fillRect(12, 8, 3, 26).fillTriangle(15, 8, 32, 14, 15, 21));
    draw('crowd', 20, 20, g => g.fillStyle(0xff8fa3).fillCircle(10, 5, 4).fillRoundedRect(4, 9, 12, 11, 4));

    this.scene.start('GameScene');
  }
}
