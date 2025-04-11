import * as THREE from "three";
import { VRM, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRMAnimation } from "../../lib/VRMAnimation/VRMAnimation.js";
import { VRMLookAtSmootherLoaderPlugin } from "../../lib/VRMLookAtSmootherLoaderPlugin/VRMLookAtSmootherLoaderPlugin.js";
import { LipSync } from "../lipSync/lipSync.js";
import { EmoteController } from "../emoteController/emoteController.js";
import { Screenplay } from "../messages/messages.js";

/**
 * 3Dキャラクターを管理するクラス
 */
export class Model {
  public vrm?: VRM | null;
  public mixer?: THREE.AnimationMixer;
  public emoteController?: EmoteController;

  private _lookAtTargetParent: THREE.Object3D;
  private _lipSync?: LipSync;

  // Add getter for the LipSync analyser node
  public get lipSyncAnalyser(): AnalyserNode | undefined {
    return this._lipSync?.analyser;
  }

  constructor(lookAtTargetParent: THREE.Object3D) {
    this._lookAtTargetParent = lookAtTargetParent;
  }

  private async initializeAudioContext(audioCtx: AudioContext) {
    // Resume the audio context if it's not running (good practice)
    if (audioCtx.state !== 'running') {
      await audioCtx.resume();
    }
    // Create LipSync using the provided context
    this._lipSync = new LipSync(audioCtx);
  }

  public async loadVRM(url: string, audioCtx: AudioContext): Promise<void> {
    const loader = new GLTFLoader();
    loader.register(
      (parser) =>
        new VRMLoaderPlugin(parser, {
          lookAtPlugin: new VRMLookAtSmootherLoaderPlugin(parser),
        })
    );

    const gltf = await loader.loadAsync(url);

    const vrm = (this.vrm = gltf.userData.vrm);
    vrm.scene.name = "VRMRoot";

    VRMUtils.rotateVRM0(vrm);
    this.mixer = new THREE.AnimationMixer(vrm.scene);

    this.emoteController = new EmoteController(vrm, this._lookAtTargetParent);

    // Initialize audio context and LipSync *after* successful VRM load, using the passed context
    await this.initializeAudioContext(audioCtx);
  }

  public unLoadVrm() {
    if (this.vrm) {
      VRMUtils.deepDispose(this.vrm.scene);
      this.vrm = null;
    }
  }

  /**
   * VRMアニメーションを読み込む
   *
   * https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm_animation-1.0/README.ja.md
   */
  public async loadAnimation(vrmAnimation: VRMAnimation): Promise<void> {
    const { vrm, mixer } = this;
    if (vrm == null || mixer == null) {
      throw new Error("You have to load VRM first");
    }

    const clip = vrmAnimation.createAnimationClip(vrm);
    const action = mixer.clipAction(clip);
    action.play();
  }

  /**
   * 音声を再生し、リップシンクを行う
   */
  public async speak(buffer: ArrayBuffer, screenplay: Screenplay) {
    // Ensure lipSync is initialized before trying to play
    if (!this._lipSync) {
      console.error("LipSync not initialized before speak");
      return;
    }
    this.emoteController?.playEmotion(screenplay.expression);
    await new Promise((resolve) => {
      this._lipSync?.playFromArrayBuffer(buffer, () => {
        resolve(true);
      });
    });
  }

  public update(delta: number): void {
    if (this._lipSync) {
      const { volume } = this._lipSync.update();
      this.emoteController?.lipSync("aa", volume);
    }

    this.emoteController?.update(delta);
    this.mixer?.update(delta);
    this.vrm?.update(delta);
  }

  public setBlinkEnabled(enabled: boolean): void {
    if (enabled) {
      this.emoteController?.playEmotion("neutral");
    } else {
      // When disabled, we keep the current emotion
      // The EmoteController will handle disabling blink internally
    }
  }
}
