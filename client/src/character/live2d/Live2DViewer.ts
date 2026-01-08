import * as PIXI from 'pixi.js';
import { Live2DModelWrapper, Live2DExpression } from './Live2DModel.js';

// Ensure PIXI is available globally for pixi-live2d-display
window.PIXI = PIXI;

/**
 * Live2D Viewer class
 * Manages the PixiJS application and Live2D model rendering
 */
export class Live2DViewer {
  public isReady: boolean = false;
  public model: Live2DModelWrapper | null = null;

  private _app: PIXI.Application | null = null;
  private _canvas: HTMLCanvasElement | null = null;
  private _lastTime: number = 0;

  constructor() {
    this._lastTime = performance.now();
  }

  /**
   * Get the analyser node for audio streaming connection
   */
  public get lipSyncAnalyser(): AnalyserNode | undefined {
    return this.model?.analyser ?? undefined;
  }

  /**
   * Setup the viewer with a canvas element
   * @param canvas HTMLCanvasElement to render to
   */
  public async setup(canvas: HTMLCanvasElement): Promise<void> {
    this._canvas = canvas;

    // Get computed styles for fixed/absolute positioned elements
    const computedStyle = window.getComputedStyle(canvas);
    const width = parseInt(computedStyle.width) || canvas.clientWidth || canvas.width || 350;
    const height = parseInt(computedStyle.height) || canvas.clientHeight || canvas.height || 450;

    // Create PixiJS Application
    this._app = new PIXI.Application({
      view: canvas,
      width,
      height,
      backgroundAlpha: 0, // Transparent background
      antialias: true,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
    });

    // Handle resize
    window.addEventListener('resize', () => this.resize());

    this.isReady = true;

    // Start update loop
    this._app.ticker.add(() => this.update());
  }

  /**
   * Load a Live2D model
   * @param modelUrl URL to the model JSON file
   * @param audioCtx AudioContext for lip-sync
   */
  public async loadLive2DModel(modelUrl: string, audioCtx: AudioContext): Promise<void> {
    if (!this._app) {
      console.error('Viewer not setup. Call setup() first.');
      return;
    }

    // Unload existing model
    if (this.model) {
      this.unloadModel();
    }

    // Create and load new model
    this.model = new Live2DModelWrapper();
    
    try {
      const pixiModel = await this.model.loadModel(modelUrl, audioCtx);
      
      // Scale and position the model
      this._fitModelToCanvas(pixiModel);
      
      // Add to stage
      this._app.stage.addChild(pixiModel);
      
      // Start idle animation if available
      try {
        this.model.playMotion('idle', 0);
      } catch {
        console.log('No idle motion found, model will be static');
      }
      
      console.log('Live2D model loaded successfully');
    } catch (error) {
      console.error('Failed to load Live2D model:', error);
      this.model = null;
    }
  }

  /**
   * Scale and position the model to fit the canvas
   */
  private _fitModelToCanvas(model: PIXI.DisplayObject & { width: number; height: number }): void {
    if (!this._app) return;

    const stageWidth = this._app.screen.width;
    const stageHeight = this._app.screen.height;

    // Scale to fit with some padding
    const scaleX = (stageWidth * 0.9) / model.width;
    const scaleY = (stageHeight * 0.9) / model.height;
    const scale = Math.min(scaleX, scaleY);

    model.scale.set(scale);

    // Position at center-bottom of canvas
    model.x = stageWidth / 2;
    model.y = stageHeight;
  }

  /**
   * Unload the current model
   */
  public unloadModel(): void {
    if (this.model?.model) {
      this._app?.stage.removeChild(this.model.model);
      this.model.unload();
    }
    this.model = null;
  }

  /**
   * Resize the canvas to fit its computed dimensions
   */
  public resize(): void {
    if (!this._app || !this._canvas) return;

    // Get computed styles for fixed/absolute positioned elements
    const computedStyle = window.getComputedStyle(this._canvas);
    const width = parseInt(computedStyle.width) || this._canvas.clientWidth || 350;
    const height = parseInt(computedStyle.height) || this._canvas.clientHeight || 450;

    if (width > 0 && height > 0) {
      this._app.renderer.resize(width, height);

      // Refit model if loaded
      if (this.model?.model) {
        this._fitModelToCanvas(this.model.model);
      }
    }
  }

  /**
   * Play an expression on the model
   * @param expression Expression name
   */
  public playExpression(expression: Live2DExpression): void {
    this.model?.playExpression(expression);
  }

  /**
   * Play a motion on the model
   * @param group Motion group name
   * @param index Motion index
   */
  public playMotion(group: string, index: number = 0): void {
    this.model?.playMotion(group, index);
  }

  /**
   * Enable/disable auto-blink
   */
  public setAutoBlinkEnabled(enabled: boolean): void {
    this.model?.setAutoBlinkEnabled(enabled);
  }

  /**
   * Update loop - called every frame
   */
  private update(): void {
    const now = performance.now();
    const delta = (now - this._lastTime) / 1000; // Convert to seconds
    this._lastTime = now;

    if (this.model) {
      // Update lip-sync from audio
      this.model.updateLipSync();
      
      // Update auto-blink
      this.model.updateBlink(delta);
    }
  }

  /**
   * Cleanup and destroy the viewer
   */
  public destroy(): void {
    this.unloadModel();
    this._app?.destroy(true, { children: true, texture: true, baseTexture: true });
    this._app = null;
    this._canvas = null;
    this.isReady = false;
  }
}
