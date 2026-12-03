// Face tracking for option D. MediaPipe Face Landmarker (vendored) gives a
// facial transformation matrix in a metric 3D space (cm) plus 2D landmarks.
// We render with an orthographic camera matching that space, and size the
// virtual head from two metric distances (cheek-to-cheek, forehead-to-chin).
import { FilesetResolver, FaceLandmarker } from './vendor/mediapipe/vision_bundle.mjs';

const LM = { forehead: 10, chin: 152, cheekL: 234, cheekR: 454 };

export async function createTracker(base = './vendor/mediapipe/', mode = 'VIDEO') {
  const fileset = await FilesetResolver.forVisionTasks(base + 'wasm');
  const landmarker = await FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: base + 'face_landmarker.task' },
    runningMode: mode,
    numFaces: 1,
    outputFacialTransformationMatrixes: true,
  });
  let lastTs = -1;
  return {
    detect(source, ts) {
      if (ts <= lastTs) ts = lastTs + 0.01;
      lastTs = ts;
      const r = landmarker.detectForVideo(source, ts);
      if (!r.faceLandmarks || !r.faceLandmarks.length || !r.facialTransformationMatrixes.length) return null;
      return { lm: r.faceLandmarks[0], m: r.facialTransformationMatrixes[0].data };
    },
    detectImage(img) {
      const r = landmarker.detect(img);
      if (!r.faceLandmarks || !r.faceLandmarks.length || !r.facialTransformationMatrixes.length) return null;
      return { lm: r.faceLandmarks[0], m: r.facialTransformationMatrixes[0].data };
    },
    LM,
  };
}
