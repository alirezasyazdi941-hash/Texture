import { VoidAppShell } from './ui-appShell';

document.addEventListener('DOMContentLoaded', () => {
  const root = document.getElementById('app');
  if (!root) return;
  new VoidAppShell(root);
});
