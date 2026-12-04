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

