# Live2D Model Setup

This folder contains Live2D Cubism models for the character display.

## Model Structure

Place your Live2D model files in a subfolder. The expected structure is:

```
live2d/
├── sample/                      # Your model folder
│   ├── sample.model3.json      # Main model file (Cubism 4) or sample.model.json (Cubism 2)
│   ├── sample.moc3              # Model data (Cubism 4) or sample.moc (Cubism 2)
│   ├── sample.physics3.json     # Physics settings (optional)
│   ├── sample.cdi3.json         # Display info (optional)
│   ├── textures/               # Texture folder
│   │   └── *.png               # Texture files
│   ├── motions/                # Motion/Animation folder (optional)
│   │   ├── idle/               # Idle animations
│   │   └── tap_body/           # Interaction animations
│   └── expressions/            # Expression files (optional)
│       ├── happy.exp3.json
│       ├── sad.exp3.json
│       └── ...
```

## Supported Formats

- **Cubism 4.x** (recommended): `.model3.json`, `.moc3`
- **Cubism 2.x** (legacy): `.model.json`, `.moc`

## Free Sample Models

You can download free sample models from Live2D:

1. **Official Cubism SDK Samples**: 
   - Download from: https://www.live2d.com/en/sdk/download/native/
   - Extract the SDK and find sample models in `Samples/Resources/`

2. **Hiyori (Free Sample)**:
   - Available in the Cubism SDK
   - A high-quality female character model

3. **Mark (Free Sample)**:
   - Available in the Cubism SDK
   - A male character model

## Using Your Model

1. Place your model folder in `client/assets/live2d/`
2. Update the model path in `client/src/main.ts`:

```typescript
const modelUrl = '/assets/live2d/your_model_folder/your_model.model3.json';
await viewer.loadLive2DModel(modelUrl, audioContext);
```

## Parameter Names

The lip-sync system automatically detects common parameter names:

- **Mouth**: `ParamMouthOpenY`, `PARAM_MOUTH_OPEN_Y`, `Param_Mouth_Open`
- **Eyes**: `ParamEyeLOpen`, `ParamEyeROpen`, etc.

If your model uses different parameter names, you may need to update `Live2DModel.ts`.

## Expressions

The system supports these expression presets:
- `neutral` - Default expression
- `happy` - Happy/joy expression
- `angry` - Angry expression
- `sad` - Sad expression
- `relaxed` - Relaxed/calm expression
- `surprised` - Surprised expression

Your model's expression names should match these, or you can customize the mapping in `Live2DModel.ts`.

## Motion Groups

Common motion groups:
- `idle` - Idle/breathing animations
- `tap_body` - Body tap reaction
- `flick_head` - Head movement

## Licensing

**Important**: Live2D models and the Live2D SDK have specific licensing requirements.

- For non-commercial/indie use: Free License Agreement
- For commercial use (> 20M JPY annual revenue): Publication License required

See: https://www.live2d.com/en/sdk/license/

## Troubleshooting

1. **Model not loading**: Check browser console for errors. Ensure all model files are accessible.
2. **Textures missing**: Verify texture paths in the .model3.json file.
3. **Animations not playing**: Check if motion files exist and are referenced in the model file.
4. **Lip-sync not working**: Ensure your model has mouth parameters defined.
