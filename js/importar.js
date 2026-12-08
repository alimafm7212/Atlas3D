/*
 * Atlas 3D: importação local de fotos com GPS.
 *
 * Tudo roda no navegador: as fotos e os arquivos .json do Google Takeout
 * são lidos daqui mesmo e nada é enviado para servidor nenhum.
 *
 * Fontes de localização, em ordem de prioridade:
 *   1. GPS no EXIF da própria foto (lido com a biblioteca exifr);
 *   2. geoDataExif / geoData do .json que o Google Takeout coloca ao lado da foto;
 *   3. sugestão pelo dia: outra foto do mesmo dia que tenha GPS;
 *   4. escolha manual na tela de revisão.
 *
 * A primeira metade deste arquivo é lógica pura (sem tela), exportada no fim
 * para os testes em tests/importar.test.mjs (rodar com: node --test tests/*.test.mjs).
 */

// --------------------------------------------------------------------------
// Configuração
// --------------------------------------------------------------------------
const MERGE_RADIUS_KM = 30;        // foto a até 30 km de um destino entra nele
const NAME_RADIUS_KM = 60;         // dá o nome da cidade conhecida mais próxima até 60 km
const NEAR_LABEL_KM = 15;          // acima disso o nome vira "Arredores de ..."
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|heic|heif|avif|tiff?)$/i;
const HEIC_EXT = /\.(heic|heif)$/i;

// Pequeno dicionário de cidades para dar nome aos lugares sem depender de
// serviços externos (o protótipo funciona até sem internet além das CDNs).
const KNOWN_PLACES = `
Porto Alegre|Brasil|-30.0346|-51.2177;Gramado|Brasil|-29.3746|-50.8764;Caxias do Sul|Brasil|-29.1678|-51.1794;
Pelotas|Brasil|-31.7654|-52.3376;Florianópolis|Brasil|-27.5954|-48.548;Curitiba|Brasil|-25.4284|-49.2733;
Foz do Iguaçu|Brasil|-25.5469|-54.5882;São Paulo|Brasil|-23.5505|-46.6333;Campinas|Brasil|-22.9099|-47.0626;
Santos|Brasil|-23.9608|-46.3336;Rio de Janeiro|Brasil|-22.9068|-43.1729;Paraty|Brasil|-23.2178|-44.7131;
Belo Horizonte|Brasil|-19.9167|-43.9345;Ouro Preto|Brasil|-20.3856|-43.5035;Vitória|Brasil|-20.3155|-40.3128;
Brasília|Brasil|-15.7939|-47.8828;Goiânia|Brasil|-16.6869|-49.2648;Campo Grande|Brasil|-20.4697|-54.6201;
Bonito|Brasil|-21.1261|-56.4836;Cuiabá|Brasil|-15.601|-56.0974;Salvador|Brasil|-12.9777|-38.5016;
Porto Seguro|Brasil|-16.4435|-39.0643;Aracaju|Brasil|-10.9472|-37.0731;Maceió|Brasil|-9.6658|-35.735;
Recife|Brasil|-8.0476|-34.877;Olinda|Brasil|-8.0089|-34.8553;Fernando de Noronha|Brasil|-3.8547|-32.4247;
João Pessoa|Brasil|-7.1195|-34.845;Natal|Brasil|-5.7945|-35.211;Fortaleza|Brasil|-3.7319|-38.5267;
Jericoacoara|Brasil|-2.7975|-40.5137;São Luís|Brasil|-2.5307|-44.3068;Teresina|Brasil|-5.0919|-42.8034;
Belém|Brasil|-1.4558|-48.4902;Manaus|Brasil|-3.119|-60.0217;Buenos Aires|Argentina|-34.6037|-58.3816;
Bariloche|Argentina|-41.1335|-71.3103;Mendoza|Argentina|-32.8895|-68.8458;Montevidéu|Uruguai|-34.9011|-56.1645;
Punta del Este|Uruguai|-34.9667|-54.95;Santiago|Chile|-33.4489|-70.6693;Lima|Peru|-12.0464|-77.0428;
Cusco|Peru|-13.532|-71.9675;Bogotá|Colômbia|4.711|-74.0721;Cartagena|Colômbia|10.391|-75.4794;
Cidade do México|México|19.4326|-99.1332;Cancún|México|21.1619|-86.8515;Nova York|Estados Unidos|40.7128|-74.006;
Miami|Estados Unidos|25.7617|-80.1918;Orlando|Estados Unidos|28.5383|-81.3792;Las Vegas|Estados Unidos|36.1699|-115.1398;
Los Angeles|Estados Unidos|34.0522|-118.2437;São Francisco|Estados Unidos|37.7749|-122.4194;Chicago|Estados Unidos|41.8781|-87.6298;
Toronto|Canadá|43.6532|-79.3832;Lisboa|Portugal|38.7223|-9.1393;Sintra|Portugal|38.8029|-9.3817;
Porto|Portugal|41.1579|-8.6291;Coimbra|Portugal|40.2033|-8.4103;Faro|Portugal|37.0194|-7.9304;
Funchal|Portugal|32.6669|-16.9241;Madri|Espanha|40.4168|-3.7038;Barcelona|Espanha|41.3874|2.1686;
Sevilha|Espanha|37.3891|-5.9845;Granada|Espanha|37.1773|-3.5986;Santiago de Compostela|Espanha|42.8782|-8.5448;
Paris|França|48.8566|2.3522;Nice|França|43.7102|7.262;Lyon|França|45.764|4.8357;Londres|Reino Unido|51.5072|-0.1276;
Edimburgo|Reino Unido|55.9533|-3.1883;Dublin|Irlanda|53.3498|-6.2603;Amsterdã|Países Baixos|52.3676|4.9041;
Bruxelas|Bélgica|50.8503|4.3517;Bruges|Bélgica|51.2093|3.2247;Berlim|Alemanha|52.52|13.405;
Munique|Alemanha|48.1351|11.582;Frankfurt|Alemanha|50.1109|8.6821;Zurique|Suíça|47.3769|8.5417;
Genebra|Suíça|46.2044|6.1432;Viena|Áustria|48.2082|16.3738;Praga|Tchéquia|50.0755|14.4378;
Budapeste|Hungria|47.4979|19.0402;Roma|Itália|41.9028|12.4964;Florença|Itália|43.7696|11.2558;
Veneza|Itália|45.4408|12.3155;Milão|Itália|45.4642|9.19;Nápoles|Itália|40.8518|14.2681;
Pisa|Itália|43.7228|10.4017;Atenas|Grécia|37.9838|23.7275;Santorini|Grécia|36.3932|25.4615;
Istambul|Turquia|41.0082|28.9784;Cairo|Egito|30.0444|31.2357;Marrakech|Marrocos|31.6295|-7.9811;
Cidade do Cabo|África do Sul|-33.9249|18.4241;Dubai|Emirados Árabes|25.2048|55.2708;Tóquio|Japão|35.6762|139.6503;
Kyoto|Japão|35.0116|135.7681;Seul|Coreia do Sul|37.5665|126.978;Pequim|China|39.9042|116.4074;
Xangai|China|31.2304|121.4737;Bangkok|Tailândia|13.7563|100.5018;Singapura|Singapura|1.3521|103.8198;
Bali|Indonésia|-8.3405|115.092;Sydney|Austrália|-33.8688|151.2093;Melbourne|Austrália|-37.8136|144.9631;
Auckland|Nova Zelândia|-36.8485|174.7633`
  .split(';')
  .map(row => row.trim())
  .filter(Boolean)
  .map(row => {
    const [name, country, lat, lng] = row.split('|');
    return { name, country, lat: Number(lat), lng: Number(lng) };
  });

// --------------------------------------------------------------------------
// Lógica pura (testável sem navegador)
// --------------------------------------------------------------------------

/** Distância em km entre dois pontos {lat, lng} na superfície da Terra. */
function haversineKm(a, b) {
  const R = 6371;
  const rad = d => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Coordenada válida? (0,0 é o "nulo" que o Takeout usa quando não há GPS.) */
function isValidCoord(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) &&
    Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
}

/** Cidade conhecida mais próxima, até maxKm. Devolve {place, km} ou null. */
function nearestPlace(lat, lng, maxKm = NAME_RADIUS_KM, places = KNOWN_PLACES) {
  let best = null;
  for (const place of places) {
    const km = haversineKm({ lat, lng }, place);
    if (km <= maxKm && (!best || km < best.km)) best = { place, km };
  }
  return best;
}

/** Nome amigável para um ponto: "Gramado", "Arredores de Gramado" ou coordenadas. */
function labelForPoint(lat, lng, places = KNOWN_PLACES) {
  const hit = nearestPlace(lat, lng, NAME_RADIUS_KM, places);
  if (!hit) {
    return { city: `Local ${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(2)}°${lng >= 0 ? 'L' : 'O'}`, country: '' };
  }
  const city = hit.km > NEAR_LABEL_KM ? `Arredores de ${hit.place.name}` : hit.place.name;
  return { city, country: hit.place.country };
}

/**
 * Lê o conteúdo de um .json do Google Takeout.
 * Exemplo real de campos usados:
 *   { "title": "IMG_2041.jpg",
 *     "photoTakenTime": { "timestamp": "1718371812" },
 *     "geoData":     { "latitude": 41.89, "longitude": 12.49 },
 *     "geoDataExif": { "latitude": 41.89, "longitude": 12.49 } }
 * Devolve {title, lat, lng, takenAt} ou null se não for um sidecar de foto.
 */
function parseTakeoutJson(json) {
  if (!json || typeof json !== 'object' || typeof json.title !== 'string') return null;
  let lat = null;
  let lng = null;
  for (const key of ['geoDataExif', 'geoData']) {
    const g = json[key];
    if (g && isValidCoord(Number(g.latitude), Number(g.longitude))) {
      lat = Number(g.latitude);
      lng = Number(g.longitude);
      break;
    }
  }
  const ts = Number(json.photoTakenTime?.timestamp);
  const takenAt = Number.isFinite(ts) && ts > 0 ? new Date(ts * 1000) : null;
  return { title: json.title, lat, lng, takenAt };
}

/**
 * Nome da foto a que um .json se refere, deduzido pelo nome do próprio .json.
 * O Takeout usa "foto.jpg.json" ou "foto.jpg.supplemental-metadata.json", e
 * corta nomes longos (ex.: "foto.jpg.supplemental-metad.json").
 */
function photoNameFromJsonName(jsonName) {
  return jsonName.replace(/\.json$/i, '').replace(/\.supp[a-z-]*$/i, '');
}

/** Pasta de um arquivo escolhido com "selecionar pasta" (webkitRelativePath). */
function folderOf(relativePath) {
  const i = relativePath.lastIndexOf('/');
  return i === -1 ? '' : relativePath.slice(0, i);
}

/** Caminho relativo de um arquivo: o que veio de um .zip ou de "selecionar pasta". */
function relPathOf(file) {
  return file.atlasPath || file.webkitRelativePath || '';
}

/**
 * Resume o que o navegador entregou, para explicar por que nenhuma foto foi
 * encontrada. Exemplo: "312 arquivos: 280 .json, 32 .mp4; 12 com 0 bytes".
 */
function describeFiles(files) {
  const byExt = new Map();
  let empty = 0;
  for (const f of files) {
    const m = /\.([a-z0-9]{1,6})$/i.exec(f.name);
    const ext = m ? '.' + m[1].toLowerCase() : '(sem extensão)';
    byExt.set(ext, (byExt.get(ext) || 0) + 1);
    if (f.size === 0) empty += 1;
  }
  const top = [...byExt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([ext, n]) => `${n} ${ext}`).join(', ');
  let text = `${files.length} arquivo${files.length === 1 ? '' : 's'}: ${top}`;
  if (empty > 0) text += `; ${empty} com 0 bytes`;
  return { text, empty, byExt };
}

/** Chave do dia, no fuso local: "2025-06-14". */
function dayKey(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return 'sem-data';
  const p = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

/**
 * Para fotos sem local, sugere o local de outra foto do mesmo dia que tenha
 * GPS, escolhendo a mais próxima no horário. Altera os itens recebidos:
 * preenche lat/lng e marca locSource = 'dia'.
 * Exemplo: 30 fotos em Roma em 14/06 e 3 sem GPS: as 3 recebem "Roma".
 */
function suggestByDay(items) {
  const withGps = items.filter(it => it.lat != null && it.takenAt);
  for (const it of items) {
    if (it.lat != null || !it.takenAt) continue;
    const key = dayKey(it.takenAt);
    let best = null;
    for (const ref of withGps) {
      if (dayKey(ref.takenAt) !== key) continue;
      const gap = Math.abs(ref.takenAt - it.takenAt);
      if (!best || gap < best.gap) best = { ref, gap };
    }
    if (best) {
      it.lat = best.ref.lat;
      it.lng = best.ref.lng;
      it.locSource = 'dia';
    }
  }
  return items;
}

/**
 * Coloca fotos (com lat/lng) dentro dos destinos. Uma foto entra no destino
 * mais próximo se ele estiver a até MERGE_RADIUS_KM; senão cria um destino
 * novo, ancorado nela, e as próximas fotos perto dali entram nele.
 * Devolve os índices dos destinos que mudaram.
 */
function groupIntoLocations(photos, locations, places = KNOWN_PLACES) {
  const touched = new Set();
  const sorted = [...photos].sort((a, b) => (a.takenAt || 0) - (b.takenAt || 0));
  for (const photo of sorted) {
    let bestIdx = -1;
    let bestKm = Infinity;
    locations.forEach((loc, idx) => {
      const km = haversineKm(photo, loc);
      if (km < bestKm) { bestKm = km; bestIdx = idx; }
    });
    if (bestIdx !== -1 && bestKm <= MERGE_RADIUS_KM) {
      locations[bestIdx].photos.push(photo);
      touched.add(bestIdx);
    } else {
      const label = labelForPoint(photo.lat, photo.lng, places);
      locations.push({
        id: `importado-${locations.length}-${Math.round(photo.lat * 1e4)}-${Math.round(photo.lng * 1e4)}`,
        city: label.city,
        country: label.country,
        lat: photo.lat,
        lng: photo.lng,
        imported: true,
        date: '',
        description: '',
        photos: [photo]
      });
      touched.add(locations.length - 1);
    }
  }
  return [...touched];
}

/** "Junho de 2025" ou "Maio a Junho de 2025" ou "Dezembro de 2024 a Janeiro de 2025". */
function formatPeriod(dates) {
  const valid = dates.filter(d => d instanceof Date && !Number.isNaN(d.getTime())).sort((a, b) => a - b);
  if (valid.length === 0) return 'Data desconhecida';
  const month = d => d.toLocaleDateString('pt-BR', { month: 'long' });
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const first = valid[0];
  const last = valid[valid.length - 1];
  if (first.getFullYear() === last.getFullYear()) {
    if (first.getMonth() === last.getMonth()) return `${cap(month(first))} de ${first.getFullYear()}`;
    return `${cap(month(first))} a ${month(last)} de ${last.getFullYear()}`;
  }
  return `${cap(month(first))} de ${first.getFullYear()} a ${month(last)} de ${last.getFullYear()}`;
}

/** Data curta no estilo das fotos de demonstração: "14 de jun. de 2025". */
function formatPhotoDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return 'Data desconhecida';
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

// --------------------------------------------------------------------------
// Parte do navegador
// --------------------------------------------------------------------------
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  (() => {
    const $ = id => document.getElementById(id);
    let reviewItems = [];          // fotos lidas aguardando revisão
    let ignoredCount = 0;          // vídeos e outros arquivos que não são foto

    // ---------- aviso de progresso ----------
    function showToast(text, progress = null) {
      $('import-toast-text').textContent = text;
      $('import-toast-bar').parentElement.classList.toggle('hidden', progress === null);
      if (progress !== null) $('import-toast-bar').style.width = `${Math.round(progress * 100)}%`;
      $('import-toast').classList.remove('hidden');
    }
    function hideToast() {
      $('import-toast').classList.add('hidden');
    }

    // ---------- leitura dos arquivos ----------
    async function readSidecars(jsonFiles) {
      const byFolderTitle = new Map();
      const byFolderName = new Map();
      for (const file of jsonFiles) {
        try {
          const data = parseTakeoutJson(JSON.parse(await file.text()));
          if (!data) continue;
          const folder = folderOf(relPathOf(file));
          byFolderTitle.set(`${folder}/${data.title}`, data);
          byFolderName.set(`${folder}/${photoNameFromJsonName(file.name)}`, data);
        } catch (err) {
          // .json que não é do Takeout (ou corrompido): só ignoramos.
        }
      }
      return file => {
        const key = `${folderOf(relPathOf(file))}/${file.name}`;
        return byFolderTitle.get(key) || byFolderName.get(key) || null;
      };
    }

    async function readPhoto(file, findSidecar) {
      let lat = null;
      let lng = null;
      let takenAt = null;
      let locSource = null;
      const hasExifr = typeof exifr !== 'undefined';

      if (hasExifr) {
        try {
          const gps = await exifr.gps(file);
          if (gps && isValidCoord(gps.latitude, gps.longitude)) {
            lat = gps.latitude;
            lng = gps.longitude;
            locSource = 'exif';
          }
        } catch (err) { /* formato sem EXIF legível */ }
        try {
          const meta = await exifr.parse(file, ['DateTimeOriginal', 'CreateDate']);
          const d = meta?.DateTimeOriginal || meta?.CreateDate;
          if (d instanceof Date && !Number.isNaN(d.getTime())) takenAt = d;
        } catch (err) { /* sem data no EXIF */ }
      }

      const side = findSidecar(file);
      if (side) {
        if (lat == null && side.lat != null) {
          lat = side.lat;
          lng = side.lng;
          locSource = 'takeout';
        }
        if (!takenAt && side.takenAt) takenAt = side.takenAt;
      }
      const dateApprox = !takenAt;
      if (!takenAt && file.lastModified) takenAt = new Date(file.lastModified);

      // HEIC não abre na maioria dos navegadores: usamos a miniatura embutida.
      let url = null;
      if (HEIC_EXT.test(file.name)) {
        if (hasExifr) {
          try { url = await exifr.thumbnailUrl(file); } catch (err) { url = null; }
        }
        url = url || fallbackImage(file.name);
      } else {
        url = URL.createObjectURL(file);
      }

      return {
        url,
        caption: file.name,
        fileName: file.name,
        size: file.size,
        takenAt,
        dateApprox,
        date: formatPhotoDate(takenAt) + (dateApprox ? ' (data do arquivo)' : ''),
        lat,
        lng,
        locSource,
        include: true,
        source: 'importado'
      };
    }

    // Abre um .zip do Takeout direto no navegador (sem descompactar no Windows).
    // Só extrai fotos e .json; vídeos e o resto ficam de fora.
    async function expandZip(zipFile) {
      if (typeof zip === 'undefined') {
        throw new Error('A biblioteca zip.js não carregou (a rede pode estar bloqueando cdn.jsdelivr.net).');
      }
      zip.configure({ useWebWorkers: false });
      const reader = new zip.ZipReader(new zip.BlobReader(zipFile));
      const entries = await reader.getEntries();
      const wanted = entries.filter(e => !e.directory && (IMAGE_EXT.test(e.filename) || /\.json$/i.test(e.filename)));
      const out = [];
      let skipped = entries.filter(e => !e.directory).length - wanted.length;
      for (let i = 0; i < wanted.length; i += 1) {
        const entry = wanted[i];
        const blob = await entry.getData(new zip.BlobWriter());
        const name = entry.filename.split('/').pop();
        const file = new File([blob], name, { lastModified: entry.lastModDate ? entry.lastModDate.getTime() : Date.now() });
        file.atlasPath = entry.filename;
        out.push(file);
        if (i % 10 === 0 || i === wanted.length - 1) {
          showToast(`Abrindo ${zipFile.name}: ${i + 1} de ${wanted.length} arquivos`, (i + 1) / wanted.length);
        }
      }
      await reader.close();
      return { files: out, skipped };
    }

    async function handleFiles(fileList) {
      let files = [...fileList];
      if (files.length === 0) {
        showToast('O navegador não entregou nenhum arquivo. Tente de novo ou escolha o arquivo .zip do Takeout.');
        return;
      }

      // .zip do Takeout: abre aqui mesmo e troca pelo conteúdo.
      const zips = files.filter(f => /\.zip$/i.test(f.name));
      let skippedInZip = 0;
      if (zips.length > 0) {
        files = files.filter(f => !zips.includes(f));
        for (const z of zips) {
          try {
            const res = await expandZip(z);
            files.push(...res.files);
            skippedInZip += res.skipped;
          } catch (err) {
            showToast(`Não consegui abrir ${z.name}: ${err.message}`);
            return;
          }
        }
      }

      const images = files.filter(f => IMAGE_EXT.test(f.name) || (f.type || '').startsWith('image/'));
      const jsons = files.filter(f => /\.json$/i.test(f.name));
      ignoredCount = files.length - images.length - jsons.length + skippedInZip;

      if (images.length === 0) {
        const info = describeFiles(files);
        let hint = 'Confira se escolheu a pasta certa (ela tem uma subpasta "Google Fotos" ou "Google Photos").';
        if (info.empty > 0) {
          hint = 'Arquivos com 0 bytes costumam estar só na nuvem do OneDrive: clique com o botão direito na pasta, escolha "Sempre manter neste dispositivo" e tente de novo, ou importe o arquivo .zip.';
        } else if (jsons.length > 0) {
          hint = 'Vieram os .json, mas nenhuma foto: as fotos podem estar em outra parte do Takeout (ex.: o arquivo -002.zip) ou o álbum só tem vídeos.';
        }
        showToast(`Nenhuma foto encontrada. Recebi ${info.text}. ${hint}`);
        console.info('[Atlas 3D] Diagnóstico da importação:', info.text, files.slice(0, 20).map(f => `${relPathOf(f)} (${f.size} bytes)`));
        return;
      }
      if (typeof exifr === 'undefined') {
        showToast('A biblioteca exifr não carregou (a rede pode estar bloqueando cdn.jsdelivr.net). Vou usar só os .json do Takeout.');
      }

      showToast(`Lendo ${jsons.length} arquivo(s) .json do Takeout...`, 0);
      const findSidecar = await readSidecars(jsons);

      const items = [];
      const BATCH = 6;
      for (let i = 0; i < images.length; i += BATCH) {
        const slice = images.slice(i, i + BATCH);
        items.push(...await Promise.all(slice.map(f => readPhoto(f, findSidecar))));
        showToast(`Lendo GPS das fotos: ${Math.min(i + BATCH, images.length)} de ${images.length}`, Math.min(i + BATCH, images.length) / images.length);
      }

      suggestByDay(items);
      items.forEach(it => { if (it.lat == null) it.include = false; });
      reviewItems = items;
      hideToast();
      openReview();
    }

    // ---------- tela de revisão ----------
    const SOURCE_LABEL = {
      exif: { text: 'GPS da foto', cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30' },
      takeout: { text: 'GPS do Takeout', cls: 'bg-sky-500/20 text-sky-200 border-sky-400/30' },
      dia: { text: 'Sugerido pelo dia', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/30' },
      manual: { text: 'Escolhido por você', cls: 'bg-violet-500/20 text-violet-200 border-violet-400/30' },
      none: { text: 'Sem localização', cls: 'bg-rose-500/20 text-rose-200 border-rose-400/30' }
    };

    function placeOptionsHtml(hasPlace) {
      const destinos = TRAVEL_LOCATIONS
        .map(loc => `<option value="dest:${escapeHtml(loc.id)}">${escapeHtml(loc.city)}</option>`)
        .join('');
      const cidades = [...KNOWN_PLACES]
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
        .map(p => `<option value="city:${KNOWN_PLACES.indexOf(p)}">${escapeHtml(p.name)} (${escapeHtml(p.country)})</option>`)
        .join('');
      return `<option value="">${hasPlace ? 'Trocar local...' : 'Escolher local...'}</option><optgroup label="Seus destinos">${destinos}</optgroup><optgroup label="Outras cidades">${cidades}</optgroup>`;
    }

    function updateReviewSummary() {
      const total = reviewItems.length;
      const located = reviewItems.filter(it => it.lat != null).length;
      const chosen = reviewItems.filter(it => it.include && it.lat != null).length;
      const parts = [`${total} foto${total === 1 ? '' : 's'} lida${total === 1 ? '' : 's'}`, `${located} com local`];
      if (total - located > 0) parts.push(`${total - located} sem local`);
      if (ignoredCount > 0) parts.push(`${ignoredCount} arquivo(s) ignorado(s), como vídeos`);
      const empty = reviewItems.filter(it => it.size === 0).length;
      if (empty > 0) parts.push(`${empty} com 0 bytes: no OneDrive, use "Sempre manter neste dispositivo" ou importe o .zip`);
      $('review-summary').textContent = parts.join(' · ');
      $('review-confirm').textContent = `Adicionar ${chosen} foto${chosen === 1 ? '' : 's'} ao globo`;
      $('review-confirm').disabled = chosen === 0;
    }

    function renderReview() {
      const list = $('review-list');
      const optionsWith = placeOptionsHtml(true);
      const optionsWithout = placeOptionsHtml(false);
      const groups = new Map();
      reviewItems.forEach((it, idx) => {
        const key = dayKey(it.takenAt);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(idx);
      });
      const keys = [...groups.keys()].sort();

      list.innerHTML = keys.map(key => {
        const first = reviewItems[groups.get(key)[0]];
        const longDate = key === 'sem-data'
          ? 'Sem data'
          : first.takenAt.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
        const title = longDate.charAt(0).toUpperCase() + longDate.slice(1);
        const rows = groups.get(key).map(idx => {
          const it = reviewItems[idx];
          const src = SOURCE_LABEL[it.lat == null ? 'none' : it.locSource] || SOURCE_LABEL.none;
          const where = it.lat == null ? '' : labelForPoint(it.lat, it.lng).city;
          return `
            <li class="flex items-center gap-3 p-2.5 rounded-2xl bg-white/[0.03] border border-white/10" data-idx="${idx}">
              <img src="${escapeHtml(it.url)}" alt="" class="w-14 h-14 rounded-xl object-cover bg-slate-800 shrink-0" loading="lazy" />
              <div class="min-w-0 flex-1">
                <p class="text-xs font-medium text-slate-100 truncate">${escapeHtml(it.fileName)}</p>
                <p class="text-[11px] text-slate-400 truncate">${escapeHtml(it.takenAt ? it.takenAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '')}${where ? ' · ' + escapeHtml(where) : ''}</p>
                <div class="mt-1.5 flex flex-wrap items-center gap-2">
                  <span class="px-2 py-0.5 rounded-full border text-[11px] ${src.cls}">${src.text}</span>
                  <select class="review-place max-w-[11rem] px-2 py-1 rounded-lg bg-slate-950 border border-white/15 text-[11px] text-slate-200" aria-label="Local da foto ${escapeHtml(it.fileName)}">${it.lat == null ? optionsWithout : optionsWith}</select>
                </div>
              </div>
              <label class="shrink-0 flex flex-col items-center gap-1 text-[11px] text-slate-400 cursor-pointer">
                <input type="checkbox" class="review-include w-5 h-5 accent-emerald-400" ${it.include ? 'checked' : ''} ${it.lat == null ? 'disabled' : ''} />
                ${it.include ? 'Incluir' : 'Não incluir'}
              </label>
            </li>`;
        }).join('');
        return `<li><h3 class="text-xs font-semibold text-slate-300 mb-2">${escapeHtml(title)} <span class="text-slate-500 font-normal">(${groups.get(key).length})</span></h3><ul class="space-y-2">${rows}</ul></li>`;
      }).join('');

      list.querySelectorAll('img').forEach(img => {
        img.addEventListener('error', () => { img.src = fallbackImage('Foto'); }, { once: true });
      });
      updateReviewSummary();
    }

    function onReviewChange(event) {
      const row = event.target.closest('[data-idx]');
      if (!row) return;
      const it = reviewItems[Number(row.dataset.idx)];
      if (event.target.classList.contains('review-include')) {
        it.include = event.target.checked;
      } else if (event.target.classList.contains('review-place')) {
        const value = event.target.value;
        let target = null;
        if (value.startsWith('dest:')) target = TRAVEL_LOCATIONS.find(loc => loc.id === value.slice(5));
        if (value.startsWith('city:')) target = KNOWN_PLACES[Number(value.slice(5))];
        if (!target) return;
        it.lat = target.lat;
        it.lng = target.lng;
        it.locSource = 'manual';
        it.include = true;
      }
      renderReview();
    }

    function openReview() {
      renderReview();
      $('review-modal').classList.remove('hidden');
      $('review-modal').classList.add('flex');
    }

    function closeReview(discard) {
      $('review-modal').classList.add('hidden');
      $('review-modal').classList.remove('flex');
      if (discard) {
        reviewItems.forEach(it => { if (it.url.startsWith('blob:')) URL.revokeObjectURL(it.url); });
        reviewItems = [];
      }
    }

    function confirmReview() {
      const chosen = reviewItems.filter(it => it.include && it.lat != null);
      reviewItems.filter(it => !chosen.includes(it)).forEach(it => {
        if (it.url.startsWith('blob:')) URL.revokeObjectURL(it.url);
      });
      reviewItems = [];
      closeReview(false);
      if (chosen.length === 0) return;

      const before = TRAVEL_LOCATIONS.length;
      const touched = groupIntoLocations(chosen, TRAVEL_LOCATIONS);
      for (const idx of touched) {
        const loc = TRAVEL_LOCATIONS[idx];
        if (!loc.imported) continue;
        loc.date = formatPeriod(loc.photos.map(p => p.takenAt));
        const n = loc.photos.length;
        loc.description = `${n} foto${n === 1 ? '' : 's'} importada${n === 1 ? '' : 's'} do seu computador. A posição veio do GPS das fotos ou do Google Takeout; nada foi enviado para a internet.`;
      }

      if (globeInstance) globeInstance.htmlElementsData([...TRAVEL_LOCATIONS]);
      renderCityPills();
      // O globo cria os marcadores novos no próximo quadro; depois disso
      // atualizamos o contador dos que já existiam.
      requestAnimationFrame(() => requestAnimationFrame(refreshMarkerCounts));

      const created = TRAVEL_LOCATIONS.length - before;
      // Abre o destino que recebeu mais fotos nesta importação.
      const newCount = idx => TRAVEL_LOCATIONS[idx].photos.filter(p => chosen.includes(p)).length;
      const biggest = touched.reduce((a, b) => (newCount(b) > newCount(a) ? b : a), touched[0]);
      showToast(`${chosen.length} foto${chosen.length === 1 ? '' : 's'} no globo, em ${touched.length} destino${touched.length === 1 ? '' : 's'} (${created} novo${created === 1 ? '' : 's'}).`);
      setTimeout(hideToast, 6000);
      selectCity(biggest);
    }

    // ---------- ligações com a tela ----------
    const fileInput = $('file-input');
    const folderInput = $('folder-input');
    const zipInput = $('zip-input');
    $('import-pick-zip').addEventListener('click', () => { $('import-menu').classList.add('hidden'); zipInput.click(); });
    zipInput.addEventListener('change', () => { handleFiles(zipInput.files); zipInput.value = ''; });
    $('btn-import-local').addEventListener('click', () => {
      $('import-menu').classList.toggle('hidden');
    });
    $('import-pick-files').addEventListener('click', () => { $('import-menu').classList.add('hidden'); fileInput.click(); });
    $('import-pick-folder').addEventListener('click', () => { $('import-menu').classList.add('hidden'); folderInput.click(); });
    document.addEventListener('click', e => {
      if (!e.target.closest('#import-menu') && !e.target.closest('#btn-import-local')) $('import-menu').classList.add('hidden');
    });
    fileInput.addEventListener('change', () => { handleFiles(fileInput.files); fileInput.value = ''; });
    folderInput.addEventListener('change', () => { handleFiles(folderInput.files); folderInput.value = ''; });

    $('import-toast-close').addEventListener('click', hideToast);
    $('review-list').addEventListener('change', onReviewChange);
    $('review-cancel').addEventListener('click', () => closeReview(true));
    $('review-close').addEventListener('click', () => closeReview(true));
    $('review-confirm').addEventListener('click', confirmReview);
    $('review-all').addEventListener('click', () => {
      reviewItems.forEach(it => { if (it.lat != null) it.include = true; });
      renderReview();
    });
    $('review-none').addEventListener('click', () => {
      reviewItems.forEach(it => { it.include = false; });
      renderReview();
    });

    // Arrastar e soltar fotos em qualquer lugar da página.
    let dragDepth = 0;
    const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
    window.addEventListener('dragenter', e => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth += 1;
      $('drop-overlay').classList.add('visible');
    });
    window.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
    window.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) $('drop-overlay').classList.remove('visible');
    });
    window.addEventListener('drop', e => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth = 0;
      $('drop-overlay').classList.remove('visible');
      handleFiles(e.dataTransfer.files);
    });

    // Para os testes de ponta a ponta e para depuração no console.
    window.atlasImport = { handleFiles, confirmReview, get reviewItems() { return reviewItems; } };
  })();
}

// Exporta a lógica pura para o Node (testes). No navegador isto é ignorado.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    KNOWN_PLACES, MERGE_RADIUS_KM, haversineKm, isValidCoord, nearestPlace, labelForPoint,
    parseTakeoutJson, photoNameFromJsonName, folderOf, relPathOf, describeFiles, dayKey, suggestByDay,
    groupIntoLocations, formatPeriod, formatPhotoDate
  };
}
