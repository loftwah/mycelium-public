# Notices for the five private Maestro snapshots

Keep this folder beside the snapshots. Preserve the original notices inside each bundle. The table identifies the additional texts and the material they cover. All five apps use the [same browser bridge](bridge/README.md).

## Fonts and marks

| Snapshot | Asset and attribution | Notice | Provenance |
| --- | --- | --- | --- |
| Spin and Share | Hanken Grotesk 3.013, Hanken Grotesk Project Authors | [OFL 1.1](fonts/Hanken-Grotesk-OFL.txt) | Both italic and normal files match App Composer’s public brand assets. The [Google Fonts notice](https://github.com/google/fonts/blob/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/hankengrotesk/OFL.txt) matches the embedded copyright. |
| All five | Space Grotesk 2.000, Space Grotesk Project Authors | [OFL 1.1](fonts/Space-Grotesk-OFL.txt) | Each dated Latin file matches App Composer’s brand asset. Copied from Paperwork revision `c8a652d`, `public/licenses/SpaceGrotesk-OFL.txt`. |
| Profile | Inter 4.001, Inter Project Authors | [OFL 1.1](fonts/Inter-OFL.txt) | Both weights match Linkarooie’s public fonts. The font version names [revision 9221beed3](https://github.com/rsms/inter/blob/9221beed3e5b521ce94050ca542f568755c17c22/LICENSE.txt). |
| Spin | Simple Icons contributors | [CC0](spin/Simple-Icons-CC0.md) | Copied from [the revision identified by Spin](https://github.com/simple-icons/simple-icons/blob/801eaab5b70f4933137069397ebbd2ce5f9ad56e/LICENSE.md). The choice directory’s SOURCES.txt identifies separate restaurant marks and other sources. Keep the Lucide licence there too. |
| LDraw | Virgil Regular 001.001, Your Own Font Foundry | [OFL 1.1](fonts/Virgil-OFL.txt) | Extracted copyright and full licence from name records 0 and 13 in the bundled Virgil-Regular.woff2. Keep all eleven original files under LDraw’s licenses directory. |
| Paperwork | Liberation Sans 1.07.4, Red Hat | [Liberation agreement with GPL v2 and exceptions](paperwork/LICENSE_LIBERATION.txt) | The four TTF files match PDF.js 6.5.438 standard_fonts. LDraw carries a different release of this family with a separate licence. |

## Code and runtime files

| Snapshot | Attribution | Notice and source |
| --- | --- | --- |
| All five | Twelve browser bridge contributors | [Versioned packages, authors and licence files](bridge/README.md) including the capnweb fork notice. |
| LDraw | Meta Platforms, Inc. and affiliates | [React 19.3.1](ldraw/react-LICENSE.txt), [React DOM 19.3.1](ldraw/react-dom-LICENSE.txt) and [Scheduler 0.28.0](ldraw/scheduler-LICENSE.txt) from each npm archive’s LICENSE. |
| LDraw | Excalidraw 0.18.1 | Retain the bundled Excalidraw-MIT.txt. See the [client configuration review](ldraw/CONFIG.md). |
| Paperwork | Devon Govett, fontkit contributors and the pdf-lib fork | [Fork notice](paperwork/fontkit-NOTICE.md) is the exact README from [@pdf-lib/fontkit 1.1.1](https://registry.npmjs.org/@pdf-lib/fontkit/-/fontkit-1.1.1.tgz). The package declares MIT. Its parent project supplies the [MIT text](paperwork/fontkit-upstream-MIT.txt) at [revision e0232dd](https://github.com/foliojs/fontkit/blob/e0232dddbb4decf040e5ed1b10fd921c831d4e40/LICENSE). |
| Paperwork | PDFium Authors and Mozilla Foundation | [JBIG2](paperwork/LICENSE_JBIG2.txt) and [PDF.js wrapper](paperwork/LICENSE_PDFJS_JBIG2.txt) |
| Paperwork | OpenJPEG authors including UCL and CNES, Mozilla Foundation | [OpenJPEG](paperwork/LICENSE_OPENJPEG.txt) and [PDF.js wrapper](paperwork/LICENSE_PDFJS_OPENJPEG.txt) |
| Paperwork | Mozilla Corporation, Marti Maria and PDF.js contributors | [QCMS](paperwork/LICENSE_QCMS.txt) and [PDF.js wrapper](paperwork/LICENSE_PDFJS_QCMS.txt) |
| Paperwork | Fabrice Bellard, Charlie Gordon and Mozilla Foundation | [QuickJS](paperwork/LICENSE_QUICKJS.txt) and [PDF.js wrapper](paperwork/LICENSE_PDFJS_QUICKJS.txt) |

The final four rows use the original wasm notices from [pdfjs-dist 6.5.438](https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-6.5.438.tgz). All seven bundled WebAssembly and JavaScript runtime files matched that archive byte for byte. Keep Paperwork’s PDF.js and pdf-lib licences.

The npm archives for React, React DOM, Scheduler, Excalidraw, PDF.js and fontkit matched the SHA-512 entries in LDraw revision `8a55737` or Paperwork revision `c8a652d`. The shared bridge rebuilt with esbuild 0.28.2 using `--bundle --minify --format=iife`. All five copies matched SHA-256 `94bd73c512e9e66f5dc5a614d6b45de8fcd484694e3da6837396f74c503b8b2d`.

Run `shasum -a 256 -c SHA256SUMS` in this directory to check the notices. These files address the identified gaps. Campaign art, personal images, trademarks and media need their own rights review before any public release. A complete transitive dependency audit remains outside this review.
