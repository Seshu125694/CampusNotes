const PASSKEY_ID_KEY = 'campusnotes_passkey_id';

export function detectClientPlatform() {
  if (typeof navigator === 'undefined') return 'Web';
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
  if (/Windows NT 10\.0|Windows NT 11/i.test(ua)) return 'Windows 10/11';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Mac OS X/i.test(ua)) return 'macOS';
  return 'Web';
}

export async function isBiometricAvailable() {
  try {
    if (
      typeof window === 'undefined' ||
      !window.PublicKeyCredential ||
      typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function'
    ) {
      return false;
    }
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

function toBase64Url(buf) {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function hasRegisteredPasskey() {
  return Boolean(localStorage.getItem(PASSKEY_ID_KEY));
}

export async function registerPlatformPasskey(user) {
  const available = await isBiometricAvailable();
  if (!available) {
    throw new Error('Device biometric / Windows Hello authenticator is not available in this browser');
  }

  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);
  const userId = new TextEncoder().encode(`campusnotes-${user.role}-${user.id}`);

  const cred = await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: {
        name: 'CampusNotes Security Pass',
        id: window.location.hostname,
      },
      user: {
        id: userId,
        name: user.email,
        displayName: user.fullName || user.email,
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
      },
      timeout: 60000,
    },
  });

  if (!cred) {
    throw new Error('Passkey registration was cancelled');
  }

  localStorage.setItem(PASSKEY_ID_KEY, toBase64Url(cred.rawId));
  return true;
}

export async function verifyPlatformPasskey() {
  const storedId = localStorage.getItem(PASSKEY_ID_KEY);
  if (!storedId) {
    throw new Error('No local biometric passkey enrolled on this device');
  }

  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);

  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      rpId: window.location.hostname,
      allowCredentials: [
        {
          id: fromBase64Url(storedId),
          type: 'public-key',
        },
      ],
      userVerification: 'required',
      timeout: 60000,
    },
  });

  if (!assertion) {
    throw new Error('Biometric verification cancelled');
  }
  return true;
}

export function clearRegisteredPasskey() {
  localStorage.removeItem(PASSKEY_ID_KEY);
}
