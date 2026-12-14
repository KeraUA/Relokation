/* qgis2web custom JavaScript. Loaded after the generated map scripts. */

// підписи областей: по центру області
layer_obl_merged_1.eachLayer(function (l) {
  var t = l.getTooltip();
  if (t) { t.options.direction = 'center'; t.options.offset = L.point(0, 0); }
});
// показ підписів залежно від масштабу
function updateLabelVisibility() {
  var z = map.getZoom();
  var c = map.getContainer().classList;
  c.toggle('hide-obl-labels', z < 5 || z > 8);   // підписи областей: рівні 5-8
  c.toggle('hide-point-labels', z < 11);         // назви закладів: від рівня 11
}
map.on('zoomend', updateLabelVisibility);
updateLabelVisibility();

// ---- герби громад на шарі «Колишнє місце» ----
var armsByHromada = {
  'Бахмутська міська територіальна громада': 'images/arms/Bakhmut.png'
  // сюди додаватимемо наступні громади: 'Назва громади': 'images/arms/файл.png'
};
var oldPoints = [];
layer__2.eachLayer(function (l) { oldPoints.push(l); });
oldPoints.forEach(function (l) {
  var url = armsByHromada[l.feature.properties.hromada_origin];
  if (!url) return;
  var popup = l.getPopup();
  var m = L.marker(l.getLatLng(), {
    icon: L.icon({ iconUrl: url, iconSize: [34, 39], iconAnchor: [17, 17],
                   popupAnchor: [0, -17], className: 'arms-icon' })
  });
  if (popup) { m.bindPopup(popup.getContent(), { maxHeight: 400 }); }
  if (typeof cluster__2 !== 'undefined') {
    cluster__2.removeLayer(l);
    cluster__2.addLayer(m);
  } else {
    layer__2.removeLayer(l);
    m.addTo(map);
  }
});

// ---- форма значків «Поточне місце» за статусом доступності (як у легенді) ----
// qgis2web інколи виводить трикутник замість кола. Тут для статусів «коло» ставимо справжнє коло.
var circleStatuses = ["безбар'єрний", 'не визначено'];
var wrongShape = [];
layer__4.eachLayer(function (l) {
  var s = l.feature.properties['access_status'] || 'не визначено';
  // у «фігурних» значків qgis2web є параметр shape; у звичайного кола його немає
  if (circleStatuses.indexOf(s) !== -1 && l.options.shape) { wrongShape.push(l); }
});
wrongShape.forEach(function (l) {
  var o = l.options;
  var m = L.circleMarker(l.getLatLng(), {
    pane: o.pane, radius: o.radius, color: o.color, weight: o.weight, opacity: o.opacity,
    fillColor: o.fillColor, fillOpacity: o.fillOpacity, interactive: true
  });
  m.feature = l.feature;
  var popup = l.getPopup();
  if (popup) { m.bindPopup(popup.getContent(), { maxHeight: popup.options.maxHeight || 400 }); }
  var tip = l.getTooltip();
  if (tip) {
    m.bindTooltip(tip.getContent(), {
      permanent: tip.options.permanent, direction: tip.options.direction,
      offset: tip.options.offset, className: tip.options.className, opacity: tip.options.opacity
    });
  }
  layer__4.removeLayer(l);
  layer__4.addLayer(m);
});

// ---- пошук закладів за назвою ----
var SearchControl = L.Control.extend({
  options: { position: 'topright' },
  onAdd: function () {
    var box = L.DomUtil.create('div', 'search-box');
    box.innerHTML =
      '<input type="text" id="search-input" placeholder="Пошук закладу за назвою…" autocomplete="off">' +
      '<div id="search-results"></div>';
    L.DomEvent.disableClickPropagation(box);
    L.DomEvent.disableScrollPropagation(box);
    return box;
  }
});
map.addControl(new SearchControl());

var searchItems = [];
layer__4.eachLayer(function (l) {
  var name = l.feature.properties['name_full'];
  if (name) {
    searchItems.push({ name: String(name), lower: String(name).toLowerCase(), layer: l });
  }
});

// перехід до знайденого закладу (рівень 16 + синє кільце на 5 с)
var highlight = null;
function goToItem(item) {
  var l = item.layer;
  var ll = l.getLatLng();
  if (highlight) { map.removeLayer(highlight); highlight = null; }
  map.setView(ll, 16, { animate: false });
  cluster__4.zoomToShowLayer(l, function () {
    l.openPopup();
    highlight = L.circleMarker(ll, {
      radius: 22, color: '#1565C0', weight: 4, fill: false, interactive: false
    }).addTo(map);
    setTimeout(function () {
      if (highlight) { map.removeLayer(highlight); highlight = null; }
    }, 5000);
  });
}

var searchInput = document.getElementById('search-input');
var searchResults = document.getElementById('search-results');

searchInput.addEventListener('input', function () {
  var q = searchInput.value.trim().toLowerCase();
  searchResults.innerHTML = '';
  if (q.length < 2) return;
  var found = searchItems.filter(function (i) { return i.lower.indexOf(q) !== -1 && passesFilter(i.layer); }).slice(0, 10);
  if (found.length === 0) {
    searchResults.innerHTML = '<div class="search-empty">Нічого не знайдено</div>';
    return;
  }
  found.forEach(function (item) {
    var row = document.createElement('div');
    row.className = 'search-row';
    row.textContent = item.name;
    row.addEventListener('click', function () {
      searchResults.innerHTML = '';
      searchInput.value = item.name;
      goToItem(item);
    });
    searchResults.appendChild(row);
  });
});

// ---- фільтри ----
var allPoints = [];
layer__4.eachLayer(function (l) { allPoints.push(l); });

var accessItems = [
  { value: "безбар'єрний",          symbol: '●', color: '#2E7D32' },
  { value: "частково безбар'єрний", symbol: '▲', color: '#F9A825' },
  { value: "бар'єрний",             symbol: '■', color: '#C62828' },
  { value: 'не визначено',          symbol: '●', color: '#757575' }
];

var filterState = { access: {}, category: '', hromada: '' };
accessItems.forEach(function (a) { filterState.access[a.value] = true; });

function passesFilter(l) {
  var p = l.feature.properties;
  var a = p['access_status'] || 'не визначено';
  if (filterState.access[a] === false) return false;
  if (filterState.category && p['category_main'] !== filterState.category) return false;
  if (filterState.hromada && p['hromada_origin'] !== filterState.hromada) return false;
  return true;
}

// перебудова кластера лише з потрібними точками
function applyFilters() {
  var visible = allPoints.filter(passesFilter);
  map.closePopup();
  cluster__4.clearLayers();
  cluster__4.addLayers(visible);
  var counter = document.getElementById('filter-counter');
  if (counter) { counter.textContent = 'Показано: ' + visible.length + ' з ' + allPoints.length; }
  updateFilterToggle();
}

// ---- кнопка «Фільтри»: показати / сховати панелі фільтрів ----
// на телефоні (вузький екран) панелі спочатку сховані
var filtersHidden = window.matchMedia('(max-width: 600px)').matches;
var filterToggleBtn = null;

function filtersAreActive() {
  if (filterState.category || filterState.hromada) { return true; }
  return accessItems.some(function (a) { return filterState.access[a.value] === false; });
}
function updateFilterToggle() {
  map.getContainer().classList.toggle('filters-hidden', filtersHidden);
  if (!filterToggleBtn) { return; }
  filterToggleBtn.textContent = filtersHidden ? 'Фільтри ▴' : 'Сховати фільтри ▾';
  filterToggleBtn.classList.toggle('has-filters', filtersAreActive());
  filterToggleBtn.title = filtersAreActive() ? 'Є увімкнені фільтри' : '';
}

var FilterToggleControl = L.Control.extend({
  options: { position: 'bottomleft' },
  onAdd: function () {
    var box = L.DomUtil.create('div', 'filter-toggle-box');
    filterToggleBtn = document.createElement('button');
    filterToggleBtn.type = 'button';
    filterToggleBtn.className = 'filter-toggle';
    filterToggleBtn.addEventListener('click', function () {
      filtersHidden = !filtersHidden;
      updateFilterToggle();
    });
    box.appendChild(filterToggleBtn);
    L.DomEvent.disableClickPropagation(box);
    L.DomEvent.disableScrollPropagation(box);
    return box;
  }
});
map.addControl(new FilterToggleControl());

var FilterControl = L.Control.extend({
  options: { position: 'bottomleft' },
  onAdd: function () {
    var box = L.DomUtil.create('div', 'filter-box');
    var title = L.DomUtil.create('div', 'filter-title', box);
    title.textContent = 'Доступність';
    accessItems.forEach(function (a) {
      var label = L.DomUtil.create('label', 'filter-row', box);
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = true;
      cb.addEventListener('change', function () {
        filterState.access[a.value] = cb.checked;
        applyFilters();
      });
      var sym = document.createElement('span');
      sym.textContent = a.symbol;
      sym.style.color = a.color;
      sym.className = 'filter-symbol';
      var txt = document.createElement('span');
      txt.textContent = a.value;
      label.appendChild(cb);
      label.appendChild(sym);
      label.appendChild(txt);
    });
    var counter = L.DomUtil.create('div', 'filter-counter', box);
    counter.id = 'filter-counter';
    L.DomEvent.disableClickPropagation(box);
    L.DomEvent.disableScrollPropagation(box);
    return box;
  }
});
map.addControl(new FilterControl());
applyFilters();

// ---- фільтр за категорією (список збирається з даних) ----
var categoryList = [];
allPoints.forEach(function (l) {
  var c = l.feature.properties['category_main'];
  if (c && categoryList.indexOf(c) === -1) { categoryList.push(c); }
});
categoryList.sort(function (a, b) { return a.localeCompare(b, 'uk'); });

var CategoryControl = L.Control.extend({
  options: { position: 'bottomleft' },
  onAdd: function () {
    var box = L.DomUtil.create('div', 'filter-box');
    var title = L.DomUtil.create('div', 'filter-title', box);
    title.textContent = 'Категорія';
    var sel = document.createElement('select');
    sel.className = 'category-select';
    var all = document.createElement('option');
    all.value = '';
    all.textContent = 'Усі категорії';
    sel.appendChild(all);
    categoryList.forEach(function (c) {
      var o = document.createElement('option');
      o.value = c;
      o.textContent = c;
      sel.appendChild(o);
    });
    sel.addEventListener('change', function () {
      filterState.category = sel.value;
      applyFilters();
    });
    box.appendChild(sel);
    L.DomEvent.disableClickPropagation(box);
    L.DomEvent.disableScrollPropagation(box);
    return box;
  }
});
map.addControl(new CategoryControl());

// ---- фільтр за громадою, з якої переміщено (список збирається з даних) ----
var hromadaList = [];
allPoints.forEach(function (l) {
  var h = l.feature.properties['hromada_origin'];
  if (h && hromadaList.indexOf(h) === -1) { hromadaList.push(h); }
});
hromadaList.sort(function (a, b) { return a.localeCompare(b, 'uk'); });

// у списку показуємо коротку назву, а в даних порівнюємо повну
function shortHromada(h) { return h.replace(' територіальна громада', ' громада'); }

var HromadaControl = L.Control.extend({
  options: { position: 'bottomleft' },
  onAdd: function () {
    var box = L.DomUtil.create('div', 'filter-box');
    var title = L.DomUtil.create('div', 'filter-title', box);
    title.textContent = 'Громада (звідки переміщено)';
    var sel = document.createElement('select');
    sel.className = 'category-select';
    var all = document.createElement('option');
    all.value = '';
    all.textContent = 'Усі громади';
    sel.appendChild(all);
    hromadaList.forEach(function (h) {
      var o = document.createElement('option');
      o.value = h;
      o.textContent = shortHromada(h);
      sel.appendChild(o);
    });
    sel.addEventListener('change', function () {
      filterState.hromada = sel.value;
      applyFilters();
    });
    box.appendChild(sel);
    L.DomEvent.disableClickPropagation(box);
    L.DomEvent.disableScrollPropagation(box);
    return box;
  }
});
map.addControl(new HromadaControl());

// ---- підкладки (вибір основи мапи) ----
function esriUrl(name) {
  return 'https://server.arcgisonline.com/ArcGIS/rest/services/' + name + '/MapServer/tile/{z}/{y}/{x}';
}
// прибираємо підкладку, яку додав qgis2web, і додаємо власний набір
var oldTiles = [];
map.eachLayer(function (l) { if (l instanceof L.TileLayer) { oldTiles.push(l); } });
oldTiles.forEach(function (l) { map.removeLayer(l); });

var baseMaps = {
  'Світла (основна)': L.tileLayer(esriUrl('Canvas/World_Light_Gray_Base'),
    { attribution: 'Tiles &copy; Esri', maxZoom: 28, maxNativeZoom: 16 }),
  'Супутник': L.tileLayer(esriUrl('World_Imagery'),
    { attribution: 'Tiles &copy; Esri, Maxar, Earthstar Geographics', maxZoom: 28, maxNativeZoom: 18 }),
  'OpenStreetMap': L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    { attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', maxZoom: 28, maxNativeZoom: 19 })
};
baseMaps['Світла (основна)'].addTo(map);
L.control.layers(baseMaps, null, { position: 'topleft', collapsed: true }).addTo(map);

// ---- автоперемикання основи: при наближенні «Світла» змінюється на OpenStreetMap ----
// AUTO_OSM_ZOOM: рівень масштабу, з якого вмикається OpenStreetMap (більше число = пізніше).
// Щоб вимкнути автоперемикання, поставте 99.
var AUTO_OSM_ZOOM = 12;
var lightMap = baseMaps['Світла (основна)'];
var osmMap = baseMaps['OpenStreetMap'];
var autoSwitched = false;   // true, якщо основу змінила мапа, а не користувач
var autoBusy = false;
var prevZoom = null;

function swapBase(from, to) {
  autoBusy = true;
  map.removeLayer(from);
  map.addLayer(to);
  autoBusy = false;
}
function autoBasemap() {
  var z = map.getZoom();
  var wasHigh = prevZoom !== null && prevZoom >= AUTO_OSM_ZOOM;
  var isHigh = z >= AUTO_OSM_ZOOM;
  if (isHigh && !wasHigh && map.hasLayer(lightMap)) {
    swapBase(lightMap, osmMap);
    autoSwitched = true;
  } else if (!isHigh && wasHigh && autoSwitched && map.hasLayer(osmMap)) {
    swapBase(osmMap, lightMap);
    autoSwitched = false;
  }
  prevZoom = z;
}
// якщо основу вибрав сам користувач, автоперемикання більше її не чіпає
map.on('baselayerchange', function () { if (!autoBusy) { autoSwitched = false; } });
map.on('zoomend', autoBasemap);
autoBasemap();

updateFilterToggle();

// ---- шапка: герб і назва мапи ----
var HEADER_TITLE = 'Донецька обласна державна адміністрація';
var HEADER_TEXT = 'Об’єкти громадського призначення територіальних громад Донецької області, переміщені до інших регіонів України';
var HEADER_ARMS = 'images/arms/Arms_of_Donetsk_Oblast.png';

var header = document.createElement('header');
header.className = 'map-header';
var arms = document.createElement('img');
arms.src = HEADER_ARMS;
arms.alt = 'Герб Донецької області';
var headerWords = document.createElement('div');
var headerTitle = document.createElement('div');
headerTitle.className = 'map-header-title';
headerTitle.textContent = HEADER_TITLE;
var headerText = document.createElement('div');
headerText.className = 'map-header-text';
headerText.textContent = HEADER_TEXT;
headerWords.appendChild(headerTitle);
headerWords.appendChild(headerText);
header.appendChild(arms);
header.appendChild(headerWords);
var mapBox = map.getContainer();
mapBox.parentNode.insertBefore(header, mapBox);
document.title = 'Переміщені об’єкти громад Донецької області';
// мапа стала нижчою: повідомляємо про це Leaflet
function refreshMapSize() { map.invalidateSize(); }
window.addEventListener('load', refreshMapSize);
refreshMapSize();
