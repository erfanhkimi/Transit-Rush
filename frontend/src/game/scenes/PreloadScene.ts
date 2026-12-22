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
    this.makeRect('ground',      32, 32, 0x2d5a27);  // grass green
    this.makeRect('road',        32, 32, 0x444455);   // dark asphalt
    this.makeRect('building',    64, 64, 0x2a2a4a);   // dark building
    this.makeRect('building_lg', 96, 96, 0x1e1e3a);   // large building
    this.makeRect('sidewalk',    32, 32, 0x888898);    // pavement
    this.makeRect('player',      20, 28, 0x00d4ff);   // cyan player
    this.makeRect('train_stop',  48, 48, 0xe63946);   // red station
    this.makeRect('bus_stop',    32, 40, 0xf4a261);   // orange bus stop
    this.makeRect('destination', 40, 40, 0xffd700);   // gold destination
    this.makeRect('crowd',       20, 20, 0xff6b6b);   // crowd blob

    this.scene.start('GameScene');
  }

  private makeRect(key: string, w: number, h: number, color: number): void {
    const g = this.make.graphics({ x: 0, y: 0 });
    g.fillStyle(color, 1);
    g.fillRect(0, 0, w, h);
    g.generateTexture(key, w, h);
    g.destroy();
  }
}
