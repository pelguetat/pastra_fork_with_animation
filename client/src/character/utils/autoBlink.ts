import { VRMExpressionManager } from "@pixiv/three-vrm";
import { BLINK_CLOSE_MAX, BLINK_OPEN_MAX } from "./emoteConstants";

/**
 * Controls automatic blinking for the VRM model
 */
export class AutoBlink {
    private _expressionManager: VRMExpressionManager;
    private _remainingTime: number;
    private _isOpen: boolean;
    private _isAutoBlink: boolean;

    constructor(expressionManager: VRMExpressionManager) {
        this._expressionManager = expressionManager;
        this._remainingTime = 0;
        this._isAutoBlink = true;
        this._isOpen = true;
    }

    /**
     * Enable or disable auto-blinking.
     * Returns the time remaining until eyes open if currently closed,
     * to allow for natural transitions when changing expressions.
     */
    public setEnable(isAuto: boolean): number {
        this._isAutoBlink = isAuto;

        // If eyes are closed, return time until they open
        if (!this._isOpen) {
            return this._remainingTime;
        }

        return 0;
    }

    public update(delta: number): void {
        if (this._remainingTime > 0) {
            this._remainingTime -= delta;
            return;
        }

        if (this._isOpen && this._isAutoBlink) {
            this.close();
            return;
        }

        this.open();
    }

    private close(): void {
        this._isOpen = false;
        this._remainingTime = BLINK_CLOSE_MAX;
        this._expressionManager.setValue("blink", 1);
    }

    private open(): void {
        this._isOpen = true;
        this._remainingTime = BLINK_OPEN_MAX;
        this._expressionManager.setValue("blink", 0);
    }
} 