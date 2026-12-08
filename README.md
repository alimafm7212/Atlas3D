# Atlas 3D

Globo 3D interativo que mostra suas fotos no lugar onde foram tiradas.

## Como abrir

* **Online:** pelo GitHub Pages deste repositório.
* **No computador:** dê dois cliques em `index.html`. Não precisa instalar nada.
  As bibliotecas vêm de CDNs (unpkg, jsDelivr, Tailwind), então é preciso internet.

## Importar fotos (tudo fica no seu computador)

Clique em **Importar Fotos** e escolha uma das opções:

1. **Arquivo .zip do Google Takeout (mais fácil):** escolha o .zip baixado, sem
   descompactar. O app abre o .zip no navegador e lê as fotos e os `.json`.
   Se o Takeout veio em várias partes (`-001.zip`, `-002.zip`), escolha todas juntas.
2. **Pasta do Google Takeout:** em takeout.google.com, exporte só o Google Fotos
   (de preferência só alguns álbuns), descompacte o `.zip` e escolha a pasta.
   O GPS vem dos arquivos `.json` que o Takeout coloca ao lado de cada foto.
3. **Fotos soltas:** fotos originais do celular (JPG, PNG, HEIC). O GPS vem do EXIF.

Também dá para arrastar e soltar os arquivos na tela.

Se aparecer "Nenhuma foto encontrada", a mensagem diz o que o navegador recebeu
(por exemplo, "4 arquivos: 3 .json, 1 .mp4"). Pastas no OneDrive com arquivos
"somente online" podem chegar com 0 bytes: use "Sempre manter neste dispositivo"
ou importe o .zip.

Antes de entrar no globo, uma **tela de revisão** agrupa as fotos por dia:

* Uma foto sem GPS recebe o local de outra foto do mesmo dia, quando existe uma.
* Você pode trocar o local de qualquer foto ou desmarcar "Incluir" para deixá-la de fora.
* Fotos a até 30 km de um destino entram nele. Por exemplo, Niterói entra em "Rio de Janeiro".

Por que não pela API do Google Fotos: desde 31/03/2025 a Library API só lê fotos
criadas pelo próprio app, e a Picker API remove a localização das fotos baixadas.
Hoje, o jeito de trazer o GPS do Google Fotos é o Takeout.

## Texturas offline (opcional)

Se a rede bloquear as imagens da Terra vindas da CDN, crie uma pasta `assets/` com
`earth-blue-marble.jpg`, `earth-topology.png` e `night-sky.png` (do pacote
`three-globe`). O app tenta a pasta local primeiro.

## Testes

```bash
node --test tests/*.test.mjs
```

Precisa só do Node 18 ou mais novo, sem instalar pacotes.

## Estrutura

| Arquivo | O que faz |
| --- | --- |
| `index.html` | Tela, globo, galeria, lightbox e o modal do Google Fotos (Picker API) |
| `js/importar.js` | Leitura de EXIF e Takeout, agrupamento, tela de revisão |
| `tests/importar.test.mjs` | Testes da lógica de importação |
