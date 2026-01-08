import * as PIXI from 'pixi.js';
import { Live2DModel as PixiLive2DModel, MotionPreloadStrategy } from 'pixi-live2d-display/cubism4';

// Register the Live2D model with PIXI
window.PIXI = PIXI;

const TIME_DOMAIN_DATA_LENGTH = 2048;

// Expression mapping for Live2D models (customize based on your model)
export const LIVE2D_EXPRESSIONS = {
  neutral: 'neutral',
  happy: 'happy',
  angry: 'angry',
  sad: 'sad',
  relaxed: 'relaxed',
  surprised: 'surprised',
} as const;

export type Live2DExpression = keyof typeof LIVE2D_EXPRESSIONS;

/**
 * Live2D Model wrapper class
 * Manages Live2D model loading, lip-sync, expressions, and animations
 */
export class Live2DModelWrapper {
  public model: PixiLive2DModel | null = null;
  public analyser: AnalyserNode | null = null;
  
  private _audioContext: AudioContext | null = null;
  private _timeDomainData: Float32Array;
  private _currentExpression: Live2DExpression = 'neutral';
  private _mouthOpenParam: string = 'ParamMouthOpenY';
  private _mouthFormParam: string = 'ParamMouthForm';
  private _eyeBlinkLParam: string = 'ParamEyeLOpen';
  private _eyeBlinkRParam: string = 'ParamEyeROpen';
  
  // Blink state
  private _isBlinking: boolean = false;
  private _blinkTimer: number = 0;
  private _nextBlinkTime: number = 0;
  private _blinkDuration: number = 0.15;
  private _autoBlinkEnabled: boolean = true;

  constructor() {
    this._timeDomainData = new Float32Array(TIME_DOMAIN_DATA_LENGTH);
    this._nextBlinkTime = this._getRandomBlinkInterval();
  }

  /**
   * Load a Live2D model from a URL
   * @param modelUrl URL to the model.json or model3.json file
   * @param audioCtx AudioContext for lip-sync
   */
  public async loadModel(modelUrl: string, audioCtx: AudioContext): Promise<PixiLive2DModel> {
    this._audioContext = audioCtx;
    
    // Create analyser for lip-sync
    this.analyser = audioCtx.createAnalyser();
    this.analyser.fftSize = TIME_DOMAIN_DATA_LENGTH;

    // Load the Live2D model
    this.model = await PixiLive2DModel.from(modelUrl, {
      motionPreload: MotionPreloadStrategy.IDLE,
    });

    // Set default anchor to center-bottom for better positioning
    this.model.anchor.set(0.5, 0.9);

    // Try to detect mouth parameter names (different models use different names)
    this._detectParameterNames();

    return this.model;
  }

  /**
   * Detect parameter names from the model's internal motion manager
   */
  private _detectParameterNames(): void {
    if (!this.model) return;

    const coreModel = this.model.internalModel?.coreModel;
    if (!coreModel) return;

    // Common mouth parameter names in Live2D models
    const mouthParams = ['ParamMouthOpenY', 'PARAM_MOUTH_OPEN_Y', 'Param_Mouth_Open'];
    const mouthFormParams = ['ParamMouthForm', 'PARAM_MOUTH_FORM', 'Param_Mouth_Form'];
    const eyeLParams = ['ParamEyeLOpen', 'PARAM_EYE_L_OPEN', 'Param_Eye_L_Open'];
    const eyeRParams = ['ParamEyeROpen', 'PARAM_EYE_R_OPEN', 'Param_Eye_R_Open'];

    // Try to find valid parameters
    for (const param of mouthParams) {
      try {
        const index = coreModel.getParameterIndex(param);
        if (index >= 0) {
          this._mouthOpenParam = param;
          break;
        }
      } catch {
        // Parameter not found, try next
      }
    }

    for (const param of mouthFormParams) {
      try {
        const index = coreModel.getParameterIndex(param);
        if (index >= 0) {
          this._mouthFormParam = param;
          break;
        }
      } catch {
        // Parameter not found, try next
      }
    }

    for (const param of eyeLParams) {
      try {
        const index = coreModel.getParameterIndex(param);
        if (index >= 0) {
          this._eyeBlinkLParam = param;
          break;
        }
      } catch {
        // Parameter not found, try next
      }
    }

    for (const param of eyeRParams) {
      try {
        const index = coreModel.getParameterIndex(param);
        if (index >= 0) {
          this._eyeBlinkRParam = param;
          break;
        }
      } catch {
        // Parameter not found, try next
      }
    }
  }

  /**
   * Play an expression on the model
   * @param expression Expression name
   */
  public playExpression(expression: Live2DExpression): void {
    if (!this.model) return;
    
    this._currentExpression = expression;
    
    // Try to play expression if the model supports it
    try {
      const expressionName = LIVE2D_EXPRESSIONS[expression] || expression;
      this.model.expression(expressionName);
    } catch (e) {
      console.warn(`Expression "${expression}" not found in model`);
    }
  }

  /**
   * Play a motion/animation on the model
   * @param group Motion group name (e.g., 'idle', 'tap_body')
   * @param index Motion index within the group
   */
  public playMotion(group: string, index: number = 0): void {
    if (!this.model) return;
    
    try {
      this.model.motion(group, index);
    } catch (e) {
      console.warn(`Motion "${group}" not found in model`);
    }
  }

  /**
   * Update lip-sync based on audio analysis
   */
  public updateLipSync(): void {
    if (!this.model || !this.analyser) return;

    const coreModel = this.model.internalModel?.coreModel;
    if (!coreModel) return;

    // Get audio data
    this.analyser.getFloatTimeDomainData(this._timeDomainData);

    // Calculate volume
    let rawVolume = 0.0;
    for (let i = 0; i < TIME_DOMAIN_DATA_LENGTH; i++) {
      rawVolume = Math.max(rawVolume, Math.abs(this._timeDomainData[i]));
    }

    // Apply sigmoid smoothing
    let volume = 1 / (1 + Math.exp(-45 * rawVolume + 5));
    if (volume < 0.1) volume = 0;

    // Set mouth parameter
    try {
      coreModel.setParameterValueById(this._mouthOpenParam, volume);
    } catch {
      // Fallback: try setting by index
      try {
        const index = coreModel.getParameterIndex(this._mouthOpenParam);
        if (index >= 0) {
          coreModel.setParameterValueByIndex(index, volume);
        }
      } catch {
        // Parameter not available
      }
    }
  }

  /**
   * Update auto-blink
   * @param delta Delta time in seconds
   */
  public updateBlink(delta: number): void {
    if (!this.model || !this._autoBlinkEnabled) return;

    const coreModel = this.model.internalModel?.coreModel;
    if (!coreModel) return;

    this._blinkTimer += delta;

    if (!this._isBlinking && this._blinkTimer >= this._nextBlinkTime) {
      // Start blink
      this._isBlinking = true;
      this._blinkTimer = 0;
    }

    if (this._isBlinking) {
      // Calculate blink progress
      const blinkProgress = this._blinkTimer / this._blinkDuration;
      
      if (blinkProgress < 0.5) {
        // Closing eyes
        const eyeValue = 1 - (blinkProgress * 2);
        this._setEyeValue(coreModel, eyeValue);
      } else if (blinkProgress < 1.0) {
        // Opening eyes
        const eyeValue = (blinkProgress - 0.5) * 2;
        this._setEyeValue(coreModel, eyeValue);
      } else {
        // Blink complete
        this._setEyeValue(coreModel, 1);
        this._isBlinking = false;
        this._blinkTimer = 0;
        this._nextBlinkTime = this._getRandomBlinkInterval();
      }
    }
  }

  private _setEyeValue(coreModel: any, value: number): void {
    try {
      coreModel.setParameterValueById(this._eyeBlinkLParam, value);
      coreModel.setParameterValueById(this._eyeBlinkRParam, value);
    } catch {
      // Parameters not available
    }
  }

  private _getRandomBlinkInterval(): number {
    // Random interval between 2-6 seconds
    return 2 + Math.random() * 4;
  }

  /**
   * Enable/disable auto-blink
   */
  public setAutoBlinkEnabled(enabled: boolean): void {
    this._autoBlinkEnabled = enabled;
    if (!enabled && this.model) {
      const coreModel = this.model.internalModel?.coreModel;
      if (coreModel) {
        this._setEyeValue(coreModel, 1);
      }
    }
  }

  /**
   * Get current expression
   */
  public get currentExpression(): Live2DExpression {
    return this._currentExpression;
  }

  /**
   * Unload the model and cleanup
   */
  public unload(): void {
    if (this.model) {
      this.model.destroy();
      this.model = null;
    }
    this.analyser = null;
  }
}
