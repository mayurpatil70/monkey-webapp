// Everything about asking for the camera and microphone.

const WANTED = {
  audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  video: { width: { ideal: 960 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 }, facingMode: 'user' },
};

/** Opens the browser's own permission pop-up. Nothing starts until the person allows it there. */
export async function askForCamera() {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    throw { kind: 'unsupported' };
  }
  try {
    return await navigator.mediaDevices.getUserMedia(WANTED);
  } catch (e) {
    throw { kind: kindOf(e), detail: e };
  }
}

function kindOf(e) {
  switch (e?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'denied';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'missing';
    case 'NotReadableError':
    case 'AbortError':
      return 'busy';
    default:
      return 'unknown';
  }
}

/** True when the person has already allowed both, so we can skip the explanation. */
export async function alreadyAllowed() {
  try {
    const [cam, mic] = await Promise.all(
      ['camera', 'microphone'].map((name) => navigator.permissions.query({ name })),
    );
    return cam.state === 'granted' && mic.state === 'granted';
  } catch {
    return false;
  }
}

export const helpFor = {
  denied: {
    title: 'Your browser is blocking the camera or microphone',
    text: 'Tap the icon beside the web address, open Permissions, set Camera and Microphone to Allow, then try again. On iPhone: Settings, Apps, Safari, Camera and Microphone. On Android, also check that your browser app itself is allowed to use them.',
  },
  missing: {
    title: 'No camera or microphone found',
    text: 'You need both for a video call. Connect them, then try again.',
  },
  busy: {
    title: 'Another app is using your camera',
    text: 'Close other video apps and browser tabs that use the camera, then try again.',
  },
  unsupported: {
    title: "This browser can't make video calls",
    text: 'If you opened this link inside another app, such as Instagram, open it in Chrome or Safari instead. The address must start with https.',
  },
  unknown: {
    title: "The camera didn't start",
    text: 'Reload the page and try again. If it keeps happening, restart your browser.',
  },
};
