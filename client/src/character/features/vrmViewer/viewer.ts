import * as THREE from "three";
import { Model } from "./model";
import { loadVRMAnimation } from "../../lib/VRMAnimation/loadVRMAnimation";
import { buildUrl } from "../../utils/buildUrl";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls";

const TIME_DOMAIN_DATA_LENGTH = 2048;

/**
 * three.jsを使った3Dビューワー
 *
 * setup()でcanvasを渡してから使う
 */
export class Viewer {
  public isReady: boolean;
  public model?: Model;
  public analyser: AnalyserNode | null = null;

  private _renderer?: THREE.WebGLRenderer;
  private _clock: THREE.Clock;
  private _scene: THREE.Scene;
  private _camera?: THREE.PerspectiveCamera;
  private _cameraControls?: OrbitControls;
  private _timeDomainData: Float32Array;
  private _isProcessingResponse: boolean = false;

  constructor() {
    this.isReady = false;
    this._timeDomainData = new Float32Array(TIME_DOMAIN_DATA_LENGTH);

    // scene
    const scene = new THREE.Scene();
    this._scene = scene;

    // light
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.6);
    directionalLight.position.set(1.0, 1.0, 1.0).normalize();
    scene.add(directionalLight);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    scene.add(ambientLight);

    // animate
    this._clock = new THREE.Clock();
    this._clock.start();
  }

  public setupAudioAnalyser(audioContext: AudioContext): void {
    this.analyser = audioContext.createAnalyser();
    this.analyser.fftSize = TIME_DOMAIN_DATA_LENGTH;
  }

  public setResponseActive(isActive: boolean): void {
    this._isProcessingResponse = isActive;
    if (this.model?.emoteController) {
      // When response is active, set neutral expression which disables blinking
      // When response is inactive, return to neutral which enables blinking
      this.model.emoteController.playEmotion("neutral");
    }
  }

  private updateLipSync(): void {
    if (!this.model?.vrm || !this.analyser || !this._isProcessingResponse) return;

    // Get audio data
    this.analyser.getFloatTimeDomainData(this._timeDomainData);
    
    // Calculate volume
    let rawVolume = 0.0;
    for (let i = 0; i < TIME_DOMAIN_DATA_LENGTH; i++) {
        rawVolume = Math.max(rawVolume, Math.abs(this._timeDomainData[i]));
    }

    // Clamp raw volume between 0 and 1 (assuming it might exceed 1 slightly)
    let volume = Math.min(1.0, rawVolume);
    
    // Optional: Add some scaling or smoothing if needed, e.g.:
    // volume = volume * 0.8; // Scale down a bit

    // Update VRM expressions
    if (this.model.vrm.expressionManager) {
        // Primary mouth shape for volume
        this.model.vrm.expressionManager.setValue('aa', volume * 0.8);
        
        // Secondary shapes for more natural movement
        this.model.vrm.expressionManager.setValue('ih', volume * 0.2);
        this.model.vrm.expressionManager.setValue('ou', volume * 0.1);
    }
  }

  public loadVrm(url: string, audioCtx: AudioContext) {
    if (this.model?.vrm) {
      this.unloadVRM();
    }

    // gltf and vrm
    this.model = new Model(this._camera || new THREE.Object3D());
    this.model.loadVRM(url, audioCtx).then(async () => {
      if (!this.model?.vrm) return;

      // Disable frustum culling
      this.model.vrm.scene.traverse((obj) => {
        obj.frustumCulled = false;
      });

      this._scene.add(this.model.vrm.scene);

      // Assuming buildUrl is available and correctly configured
      // Use root-relative path as before
      const animUrl = buildUrl ? buildUrl("/assets/idle_loop.vrma") : "/assets/idle_loop.vrma"; 
      try {
        const vrma = await loadVRMAnimation(animUrl); 
        if (vrma) this.model.loadAnimation(vrma);
      } catch (e) {
        console.error("Failed to load animation:", e);
      }

      // HACK: アニメーションの原点がずれているので再生後にカメラ位置を調整する
      requestAnimationFrame(() => {
        this.resetCamera();
      });
    });
  }

  public unloadVRM(): void {
    if (this.model?.vrm) {
      this._scene.remove(this.model.vrm.scene);
      this.model?.unLoadVrm();
    }
  }

  /**
   * Reactで管理しているCanvasを後から設定する
   */
  public setup(canvas: HTMLCanvasElement) {
    const parentElement = canvas.parentElement;
    const width = parentElement?.clientWidth || canvas.width;
    const height = parentElement?.clientHeight || canvas.height;
    // renderer
    this._renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      alpha: true,
      antialias: true,
    });
    this._renderer.outputColorSpace = THREE.SRGBColorSpace;
    this._renderer.setSize(width, height);
    this._renderer.setPixelRatio(window.devicePixelRatio);

    // camera
    this._camera = new THREE.PerspectiveCamera(20.0, width / height, 0.1, 20.0);
    this._camera.position.set(0, 1.3, 1.5);
    
    // camera controls - Initialized here
    this._cameraControls = new OrbitControls(
      this._camera,
      this._renderer.domElement
    );
    this._cameraControls.target.set(0, 1.3, 0); // Set target after initialization
    this._cameraControls.screenSpacePanning = true;
    this._cameraControls.update();

    window.addEventListener("resize", () => {
      this.resize();
    });
    this.isReady = true;
    this.update();
  }

  /**
   * canvasの親要素を参照してサイズを変更する
   */
  public resize() {
    if (!this._renderer) return;

    const parentElement = this._renderer.domElement.parentElement;
    if (!parentElement) return;

    this._renderer.setPixelRatio(window.devicePixelRatio);
    this._renderer.setSize(
      parentElement.clientWidth,
      parentElement.clientHeight
    );

    if (!this._camera) return;
    this._camera.aspect =
      parentElement.clientWidth / parentElement.clientHeight;
    this._camera.updateProjectionMatrix();
  }

  /**
   * VRMのheadノードを参照してカメラ位置を調整する
   */
  public resetCamera() {
    const headNode = this.model?.vrm?.humanoid.getNormalizedBoneNode("head");

    if (headNode && this._camera && this._cameraControls) { // Add null checks
      const headWPos = headNode.getWorldPosition(new THREE.Vector3());
      this._camera.position.set(
        this._camera.position.x,
        headWPos.y,
        this._camera.position.z
      );
      this._cameraControls.target.set(headWPos.x, headWPos.y, headWPos.z);
      this._cameraControls.update();
    }
  }

  public update = () => {
    requestAnimationFrame(this.update);
    const delta = this._clock.getDelta();
    // update vrm components
    if (this.model) {
      this.model.update(delta); // This should now handle lip sync via its internal LipSync instance
    }

    // Update lip sync
    this.updateLipSync();

    if (this._renderer && this._camera) {
      this._renderer.render(this._scene, this._camera);
    }
  };
}
