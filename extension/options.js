const key = document.querySelector('#key'), status = document.querySelector('#status');
const show = async () => {
  const { apiKey } = await chrome.storage.local.get('apiKey');
  key.value = '';
  key.placeholder = apiKey ? `Saved, ending in ${apiKey.slice(-4)}` : 'sk-ant-...';
};
document.querySelector('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!key.value.trim()) return;
  await chrome.storage.local.set({ apiKey: key.value.trim() });
  await show();
  status.textContent = 'Saved. Reload any open RefTown page.';
});
document.querySelector('#remove').addEventListener('click', async () => {
  await chrome.storage.local.remove('apiKey');
  await show();
  status.textContent = 'Removed.';
});
show();
