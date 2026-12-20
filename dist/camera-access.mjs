export function requestCamera() {
  if (!isSecureContext) throw new Error('La caméra nécessite une page HTTPS.');
  if (!navigator.mediaDevices?.getUserMedia)
    throw new Error('La caméra est indisponible dans cette fenêtre. Ouvrez le lien dans Safari ou Chrome.');
  const policy = document.permissionsPolicy || document.featurePolicy;
  if (policy?.allowsFeature && !policy.allowsFeature('camera')) {
    const error = new Error(
      'La caméra est bloquée dans cette fenêtre. Ouvrez le site dans un nouvel onglet Safari ou Chrome.',
    );
    error.name = 'CameraPolicyError';
    throw error;
  }
  // Call immediately in the click handler: no import, model load or permission
  // query is awaited before the browser's native camera request.
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 } },
  });
}
export function cameraFailure(error, stage) {
  if (stage !== 'permission')
    return `Caméra autorisée, mais ${stage === 'video' ? 'le flux vidéo ne démarre pas' : 'la détection ne démarre pas'} : ${error.message}`;
  if (error.name === 'CameraPolicyError') return error.message;
  if (error.name === 'NotAllowedError' || error.name === 'SecurityError')
    return 'Accès caméra bloqué. Dans Safari : menu de la page → Réglages du site web → Caméra → Demander ou Autoriser. Puis réessayez.';
  if (error.name === 'NotFoundError') return 'Aucune caméra accessible sur cet appareil.';
  if (error.name === 'NotReadableError')
    return 'Caméra indisponible. Fermez les autres apps qui l’utilisent, puis réessayez.';
  return 'Impossible d’ouvrir la caméra : ' + error.message;
}
