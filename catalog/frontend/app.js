const ui = {
  cards: document.querySelector('#cards'),
  total: document.querySelector('#total'),
  status: document.querySelector('#status'),
  search: document.querySelector('#search'),
  reload: document.querySelector('#reload'),
  empty: document.querySelector('#empty'),
  template: document.querySelector('#card-template')
};
let equipment = [];
let loaded = false;

function renderCatalog() {
  if (!loaded) return;
  const query = ui.search.value.trim().toLocaleLowerCase('ru');
  const visible = equipment.filter(item => item.name.toLocaleLowerCase('ru').includes(query));
  const fragment = document.createDocumentFragment();
  for (const item of visible) {
    const card = ui.template.content.cloneNode(true);
    card.querySelector('.item-number').textContent = `№ ${String(item.id).padStart(2, '0')}`;
    card.querySelector('h3').textContent = item.name;
    fragment.appendChild(card);
  }
  ui.cards.replaceChildren(fragment);
  ui.total.textContent = equipment.length;
  ui.empty.hidden = !loaded || visible.length > 0;
  if (loaded) {
    ui.empty.textContent = equipment.length === 0 ? 'В базе пока нет оборудования.' : 'По вашему запросу ничего не найдено.';
    ui.status.textContent = `Данные получены из базы · Показано: ${visible.length} из ${equipment.length}`;
  }
}

async function refreshCatalog() {
  ui.reload.disabled = true;
  loaded = false;
  ui.empty.hidden = true;
  ui.status.className = '';
  ui.status.textContent = 'Загружаем каталог…';
  try {
    const response = await fetch('/api/items', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const result = await response.json();
    if (!Array.isArray(result) || !result.every(item => item && Number.isInteger(item.id) && typeof item.name === 'string')) {
      throw new Error('Неверный формат ответа API');
    }
    equipment = result;
    loaded = true;
    renderCatalog();
  } catch (error) {
    equipment = [];
    ui.cards.replaceChildren();
    ui.total.textContent = '—';
    ui.status.className = 'error';
    ui.status.textContent = `Не удалось загрузить каталог: ${error.message}. Проверьте контейнеры и нажмите «Обновить».`;
  } finally {
    ui.reload.disabled = false;
  }
}

ui.search.addEventListener('input', renderCatalog);
ui.reload.addEventListener('click', refreshCatalog);
refreshCatalog();
