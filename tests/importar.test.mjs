// Testes da lógica de importação. Rodar com: node --test tests/*.test.mjs
// Não precisam de navegador nem de instalar nada além do Node 18+.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const imp = require('../js/importar.js');

const ROMA = { lat: 41.9028, lng: 12.4964 };
const PORTO_ALEGRE = { lat: -30.0346, lng: -51.2177 };

test('haversineKm: Porto Alegre a Gramado fica a cerca de 80 km', () => {
  const km = imp.haversineKm(PORTO_ALEGRE, { lat: -29.3746, lng: -50.8764 });
  assert.ok(km > 75 && km < 90, `deu ${km}`);
});

test('isValidCoord recusa (0,0), que é o "sem GPS" do Takeout', () => {
  assert.equal(imp.isValidCoord(0, 0), false);
  assert.equal(imp.isValidCoord(NaN, 10), false);
  assert.equal(imp.isValidCoord(91, 10), false);
  assert.equal(imp.isValidCoord(-30.03, -51.21), true);
});

test('parseTakeoutJson lê geoDataExif antes de geoData e converte o timestamp', () => {
  const data = imp.parseTakeoutJson({
    title: 'IMG_2041.jpg',
    photoTakenTime: { timestamp: '1718371812' },
    geoData: { latitude: 1, longitude: 1 },
    geoDataExif: { latitude: 41.89, longitude: 12.49 }
  });
  assert.equal(data.title, 'IMG_2041.jpg');
  assert.equal(data.lat, 41.89);
  assert.equal(data.lng, 12.49);
  assert.equal(data.takenAt.toISOString(), '2024-06-14T13:30:12.000Z');
});

test('parseTakeoutJson trata geoData zerado como sem local', () => {
  const data = imp.parseTakeoutJson({ title: 'a.jpg', geoData: { latitude: 0, longitude: 0 } });
  assert.equal(data.lat, null);
  assert.equal(imp.parseTakeoutJson({ albumData: {} }), null, 'metadata de álbum não é foto');
});

test('photoNameFromJsonName entende os três formatos do Takeout', () => {
  assert.equal(imp.photoNameFromJsonName('IMG_1.jpg.json'), 'IMG_1.jpg');
  assert.equal(imp.photoNameFromJsonName('IMG_1.jpg.supplemental-metadata.json'), 'IMG_1.jpg');
  assert.equal(imp.photoNameFromJsonName('IMG_1.jpg.supplemental-metad.json'), 'IMG_1.jpg');
});

test('labelForPoint nomeia a cidade, os arredores ou as coordenadas', () => {
  assert.equal(imp.labelForPoint(41.9, 12.5).city, 'Roma');
  assert.match(imp.labelForPoint(41.6, 12.5).city, /^Arredores de /);
  assert.match(imp.labelForPoint(-60, -30).city, /^Local 60\.00°S, 30\.00°O$/);
});

test('suggestByDay usa a foto com GPS do mesmo dia mais próxima no horário', () => {
  const items = [
    { takenAt: new Date(2025, 5, 14, 9, 0), lat: ROMA.lat, lng: ROMA.lng, locSource: 'exif' },
    { takenAt: new Date(2025, 5, 14, 18, 0), lat: 43.7696, lng: 11.2558, locSource: 'exif' },
    { takenAt: new Date(2025, 5, 14, 17, 30), lat: null, lng: null },
    { takenAt: new Date(2025, 5, 15, 10, 0), lat: null, lng: null }
  ];
  imp.suggestByDay(items);
  assert.equal(items[2].lat, 43.7696, 'pega Florença (18h), não Roma (9h)');
  assert.equal(items[2].locSource, 'dia');
  assert.equal(items[3].lat, null, 'outro dia sem referência continua sem local');
});

test('groupIntoLocations junta até 30 km e cria destino novo além disso', () => {
  const locations = [{ id: 'poa', city: 'Porto Alegre', ...PORTO_ALEGRE, photos: [] }];
  const photos = [
    { lat: -30.05, lng: -51.2, takenAt: new Date(2025, 0, 1) },      // Porto Alegre
    { lat: -29.375, lng: -50.876, takenAt: new Date(2025, 0, 2) },   // Gramado
    { lat: -29.38, lng: -50.87, takenAt: new Date(2025, 0, 3) }      // Gramado de novo
  ];
  const touched = imp.groupIntoLocations(photos, locations);
  assert.equal(locations.length, 2);
  assert.equal(locations[0].photos.length, 1);
  assert.equal(locations[1].city, 'Gramado');
  assert.equal(locations[1].country, 'Brasil');
  assert.equal(locations[1].imported, true);
  assert.equal(locations[1].photos.length, 2);
  assert.deepEqual(touched.sort(), [0, 1]);
});

test('formatPeriod escreve o período em português', () => {
  assert.equal(imp.formatPeriod([new Date(2025, 5, 14)]), 'Junho de 2025');
  assert.equal(imp.formatPeriod([new Date(2025, 4, 2), new Date(2025, 5, 1)]), 'Maio a junho de 2025');
  assert.equal(imp.formatPeriod([new Date(2024, 11, 30), new Date(2025, 0, 2)]), 'Dezembro de 2024 a janeiro de 2025');
  assert.equal(imp.formatPeriod([]), 'Data desconhecida');
});

test('describeFiles resume extensões e arquivos vazios (diagnóstico)', () => {
  const files = [
    { name: 'a.json', size: 10 }, { name: 'b.json', size: 12 }, { name: 'c.MP4', size: 0 }, { name: 'LEIAME', size: 5 }
  ];
  const info = imp.describeFiles(files);
  assert.equal(info.empty, 1);
  assert.equal(info.byExt.get('.json'), 2);
  assert.equal(info.byExt.get('.mp4'), 1);
  assert.match(info.text, /^4 arquivos: 2 \.json/);
  assert.match(info.text, /1 com 0 bytes$/);
});

test('relPathOf prefere o caminho de dentro do .zip', () => {
  assert.equal(imp.relPathOf({ atlasPath: 'Takeout/Google Fotos/a.jpg', webkitRelativePath: '' }), 'Takeout/Google Fotos/a.jpg');
  assert.equal(imp.relPathOf({ webkitRelativePath: 'Takeout/x/b.jpg' }), 'Takeout/x/b.jpg');
  assert.equal(imp.relPathOf({}), '');
});
