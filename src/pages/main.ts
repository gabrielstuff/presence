// Keep the startup error visible even when the application module cannot load.
function startupFailed() {
  const status = document.getElementById('message');
  if (status) status.textContent = 'L’interface n’a pas démarré. Rechargez la page dans Safari ou Chrome.';
}

const timer = window.setTimeout(startupFailed, 12000);
void import('../orchestrators/app.ts').catch(startupFailed).finally(() => window.clearTimeout(timer));
