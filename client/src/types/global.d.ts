// Global type declarations for Live2D and PIXI

import * as PIXI from 'pixi.js';

declare global {
  interface Window {
    PIXI: typeof PIXI;
  }
}

// Extend pixi-live2d-display types if needed
declare module 'pixi-live2d-display' {
  export interface Live2DModel extends PIXI.Container {
    anchor: PIXI.ObservablePoint;
    internalModel?: {
      coreModel?: {
        setParameterValueById(id: string, value: number): void;
        setParameterValueByIndex(index: number, value: number): void;
        getParameterIndex(id: string): number;
      };
    };
    expression(name: string): void;
    motion(group: string, index?: number): void;
  }

  export enum MotionPreloadStrategy {
    NONE = 'NONE',
    IDLE = 'IDLE',
    ALL = 'ALL',
  }

  export const Live2DModel: {
    from(
      source: string | object,
      options?: {
        motionPreload?: MotionPreloadStrategy;
        [key: string]: unknown;
      }
    ): Promise<Live2DModel>;
  };
}

export {};
